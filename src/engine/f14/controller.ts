/**
 * Interacción de F14: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - El carro se separa arrastrándolo a lo largo de la guía (el arrastre sobre el plano de la mesada a la altura del eje
 *   da cuántos cm se desplazó) y se suelta al levantar el botón: la velocidad de la mano en los últimos 120 ms es la de
 *   la suelta (soltar quieto = 0; soltar arrastrando = empujón). Clic en el carro en movimiento: se detiene con la mano.
 * - Dial del émbolo: arrastre vertical o rueda cambia b; clic, lectura con la dirección REAL de la cámara (paralaje).
 * - Botonera del motor: encendido y embrague con clic; frecuencia y amplitud con arrastre vertical o rueda.
 * - Cabezal de la cámara: arrastre horizontal lo gira (desalineación con la guía).
 * - La tarjeta de calibración se lleva en la mano: soltada detrás de la guía queda puesta; en otro lugar, a un lado. Lo
 *   que se lleva no atraviesa los aparatos macizos ni sale de la mesada.
 * - Clic en trabas, topes, cubierta, resorte, émbolo, embrague, tomas y botones del registrador: el comando
 *   correspondiente. Clic y arrastre se distinguen por un umbral de 6 px. Los topes los decide el dominio: un rechazo
 *   avisa.
 */
import { clampToBench } from '../interaction/viewport';
import type { F14Host } from './host';
import type { F14Lab3D } from './F14Lab3D';
import type { F14Command, F14DispatchResult } from '../../simulation/f14-world/commands';
import type { F14ObjKind, F14World, Pose } from '../../simulation/f14-world/types';
import { GEOF14 } from '../../simulation/f14-world/geometry';
import { gliderMovingF14, drivingF14, recordingF14 } from '../../simulation/f14-world/world';
import { eyePoint, homeOf, objRoom, type EyeKeyF14 } from './layout';

export interface PickHitF {
  id: string;
  part?: string;
}

export interface ViewAdapterF {
  toBench(sx: number, sy: number, z: number): { x: number; y: number };
  /** Punto del plano vertical y = `y` bajo el puntero (x, z en cm de la sala). */
  toWall?(sx: number, sy: number, y: number): { x: number; z: number };
  solidPush?(id: string, cur: { x: number; y: number }, x: number, y: number, resting: readonly string[], grounded: boolean, point?: boolean): { x: number; y: number };
  solidFloor?(id: string, cur: { x: number; y: number; z: number }, x: number, y: number, resting: readonly string[]): number;
  pick(sx: number, sy: number, excludeId?: string | null): PickHitF | null;
  viewW(): number;
  setOrbitEnabled(on: boolean): void;
  edgePan(dir: -1 | 1, dt: number): void;
}

export interface HeldF {
  id: string;
  kind: F14ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'pull' | 'dial' | 'freq' | 'amp' | 'tilt';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  /** Punto de agarre sobre el plano de trabajo (cm de la sala) y valor inicial. */
  x0: number;
  v0: number;
  /** Historia reciente del gesto (s, valor): da la velocidad de la suelta. */
  trail: Array<{ t: number; v: number }>;
}

const CLICK_PX = 6;
const G = GEOF14;
/** Ventana de la velocidad de la suelta (s). */
const RELEASE_WINDOW = 0.12;
const round = (v: number, step: number) => Math.round(v / step) * step;

export class F14Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F14 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Registro y cresta que se leen en la pantalla del registrador. */
  crest = { run: -1, n: 1 };
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F14Host, private lab: F14Lab3D) {}

  private get w(): F14World {
    return this.host.runtime.world;
  }

  private dispatch(c: F14Command): F14DispatchResult {
    return this.host.runtime.dispatch(c);
  }

  private blocked(): boolean {
    return this.w.safety.stoppedByTeacher;
  }

  obj(id: string) {
    return this.w.objects[id] ?? null;
  }

  private hintOnce(key: string, level: 'info' | 'warn' = 'info', params?: Record<string, unknown>) {
    if (this.hinted.has(key) || !this.host.guidedHints()) return;
    this.hinted.add(key);
    this.host.notify(level, key, params);
  }

  private warn(key: string, gapS = 3, params?: Record<string, unknown>) {
    if (this.now - (this.lastWarn.get(key) ?? -99) < gapS) return;
    this.lastWarn.set(key, this.now);
    this.host.notify('warn', key, params);
  }

  run<R extends { ok: boolean; code?: string }>(r: R): R {
    if (!r.ok && r.code) this.warn(`f14.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F14Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: G.eqX, y: -200, z: 60 };
  }

  /** Paralaje (°, con signo) entre la vista y la normal de la escala, medido a lo largo del eje en que la escala crece. */
  private parallax(p: { x: number; y: number; z: number }, axis: { x: number; y: number; z: number }) {
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.asin(Math.max(-1, Math.min(1, (v.x * axis.x + v.y * axis.y + v.z * axis.z) / len))) * 180) / Math.PI;
  }

  /** Dial: desvío de la vista frente a la cara (horizontal o vertical, el mayor de los dos). */
  viewOf(target: EyeKeyF14) {
    const p = eyePoint(this.w, target);
    const h = this.parallax(p, { x: 1, y: 0, z: 0 });
    const v = this.parallax(p, { x: 0, y: 0, z: 1 });
    return Math.abs(h) >= Math.abs(v) ? h : v;
  }

  // ─────────────── Lecturas y botones ───────────────

  private lastRun(): number | undefined {
    const w = this.w;
    return this.crest.run >= 0 && w.runs[this.crest.run] ? this.crest.run : w.runOrder[w.runOrder.length - 1];
  }

  private lens(r: F14DispatchResult, target: 'logger01' | 'dial') {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readPosition() {
    return this.lens(this.send({ type: 'readPosition' }), 'logger01');
  }

  readForce() {
    return this.lens(this.send({ type: 'readForce' }), 'logger01');
  }

  /** Lee la cresta n del registro elegido (por defecto, el último). */
  readPeak(n = this.crest.n, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readPeak', n, run }), 'logger01');
  }

  readSpeed(n = 1, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readSpeed', n, run }), 'logger01');
  }

  readSettle(run = this.lastRun()) {
    return this.lens(this.send({ type: 'readSettle', run }), 'logger01');
  }

  readSteady(run = this.lastRun()) {
    return this.lens(this.send({ type: 'readSteady', run }), 'logger01');
  }

  readDial() {
    return this.lens(this.send({ type: 'readDial', viewDeg: Math.round(this.viewOf('dial') * 10) / 10 }), 'dial');
  }

  cycleRate() {
    const rates = this.w.params.rates;
    const i = rates.indexOf(this.w.camera.rateHz);
    return this.send({ type: 'setRate', hz: rates[(i + 1) % rates.length] });
  }

  cycleRange() {
    return this.send({ type: 'setRange', idx: (this.w.camera.rangeIdx + 1) % this.w.params.camera.ranges.length });
  }

  toggleRecording() {
    return this.send({ type: recordingF14(this.w) ? 'stopRecording' : 'startRecording' });
  }

  dampingTo(b: number) {
    const p = this.w.params;
    return this.run(this.dispatch({ type: 'setDamping', b: Math.max(0, Math.min(p.dialMax, round(b, p.dialStep))) }));
  }

  frequencyTo(hz: number) {
    return this.run(this.dispatch({ type: 'setFrequency', hz: Math.max(0, Math.min(this.w.params.freqMax + 1, round(hz, 0.05))) }));
  }

  ampTo(cm: number) {
    return this.run(this.dispatch({ type: 'setDriveAmp', cm: Math.max(0, Math.min(this.w.params.ampMaxCm, round(cm, 0.1))) }));
  }

  /** Carro quieto, en movimiento o sostenido: el clic lo detiene con la mano. */
  stopGlider() {
    return this.send({ type: 'stopGlider' }, null);
  }

  // ─────────────── Puntero ───────────────

  onPointerDown(sx: number, sy: number, button: number): boolean {
    if (button !== 0 || !this.view) return false;
    this.pointer = { x: sx, y: sy };
    const hit = this.view.pick(sx, sy, this.held?.id ?? null);
    if (!hit) {
      if (!this.held) this.host.select(null);
      return false;
    }
    this.host.select(hit.id);
    if (this.blocked()) return true;
    if (this.held) {
      this.drop();
      return true;
    }
    const kind = this.knobFor(hit);
    if (kind) {
      this.knob = { kind, id: hit.id, sx, sy, moved: false, x0: 0, v0: 0, trail: [] };
      this.view.setOrbitEnabled(false);
    }
    this.downAt = { x: sx, y: sy, ...hit };
    return true;
  }

  onPointerMove(sx: number, sy: number) {
    this.pointer = { x: sx, y: sy };
    const k = this.knob;
    if (k) {
      if (!k.moved && Math.hypot(sx - k.sx, sy - k.sy) < CLICK_PX) return;
      if (!k.moved) this.startKnob(k);
      k.moved = true;
      this.driveKnob(k, sx, sy);
      return;
    }
    const d = this.downAt;
    if (d && !this.held && Math.hypot(sx - d.x, sy - d.y) >= CLICK_PX) {
      this.downAt = null;
      this.grab(d.id);
      return;
    }
    if (!this.held && this.view) {
      const h = this.view.pick(sx, sy, null);
      this.hovered = h?.id ?? null;
      this.hoveredPart = h?.part ?? null;
    }
  }

  onPointerUp() {
    const k = this.knob;
    if (k) {
      this.knob = null;
      this.view?.setOrbitEnabled(true);
      if (!k.moved) this.click(k.id, this.downAt?.part);
      else this.endKnob(k);
      this.downAt = null;
      return;
    }
    const d = this.downAt;
    this.downAt = null;
    if (d) {
      this.click(d.id, d.part);
      return;
    }
    if (this.held && !this.held.keyboard) this.drop();
  }

  onWheel(dy: number): boolean {
    const notch = dy > 0 ? -1 : 1;
    const w = this.w;
    if (this.hovered === 'damper01' && this.hoveredPart === 'dial') return this.dampingTo(w.damper.dial + notch * w.params.dialStep), true;
    if (this.hovered === 'motor01' && this.hoveredPart === 'freq') return this.frequencyTo(w.driver.freqHz + notch * 0.05), true;
    if (this.hovered === 'motor01' && this.hoveredPart === 'amp') return this.ampTo(w.driver.ampCm + notch * 0.1), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, trabas, tomas, dial. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'base01':
        if (part === 'lockA' || part === 'lockB') return this.send({ type: 'secureBase', on: !w.baseSecured }, 'metal');
        break;
      case 'rail01':
        if (!w.glider.onRail || w.glider.crashed) return this.send({ type: 'seatGlider', on: true }, 'clink');
        break;
      case 'glider01':
        if (!w.glider.onRail || w.glider.crashed) return this.send({ type: 'seatGlider', on: true }, 'clink');
        if (gliderMovingF14(w) || w.glider.held) return this.stopGlider();
        break;
      case 'spring01':
        return this.send({ type: 'attachSpring', on: !w.springAttached }, 'metal');
      case 'damper01':
        if (part === 'dial') return this.readDial();
        return this.send({ type: 'attachDamper', on: !w.damper.attached }, 'metal');
      case 'motor01':
        if (part === 'power') return this.send({ type: 'motorPower', on: !w.driver.on });
        if (part === 'clutch') return this.send({ type: 'setClutch', on: !w.driver.clutch }, 'metal');
        if (part === 'freq' || part === 'amp') return this.lab.camera?.eyeLevel('motor01');
        break;
      case 'ecc01':
        return this.send({ type: 'coupleDriver', on: !w.driver.coupled }, 'metal');
      case 'stops01':
        return this.send({ type: 'mountStops', on: !w.stops.mounted }, 'metal');
      case 'cover01':
        return this.send({ type: 'setCover', closed: !w.coverClosed }, 'metal');
      case 'card01':
        return this.send({ type: 'placeCard', on: !w.camera.card }, 'clink');
      case 'camera01':
        return this.lab.camera?.focusObject(id, true);
      case 'accel01':
        return this.send({ type: 'connectAccel', on: !w.accelConnected }, 'clink');
      case 'force01':
        return this.send({ type: 'connectForce', on: !w.force.connected }, 'clink');
      case 'logger01':
        if (part === 'rec') return this.toggleRecording();
        if (part === 'zero') return this.send({ type: 'zeroCamera' });
        if (part === 'zeroF') return this.send({ type: 'zeroForce' });
        if (part === 'cal') return this.send({ type: 'calibrateCamera' });
        if (part === 'range') return this.cycleRange();
        if (part === 'rate') return this.cycleRate();
        if (part === 'plugC') return this.send({ type: 'connectCamera', on: !w.camera.connected }, 'clink');
        if (part === 'plugF') return this.send({ type: 'connectForce', on: !w.force.connected }, 'clink');
        if (part === 'plugA') return this.send({ type: 'connectAccel', on: !w.accelConnected }, 'clink');
        if (!recordingF14(w) && w.runOrder.length && (gliderMovingF14(w) || drivingF14(w))) return this.host.onLens?.('logger01');
        return this.readPosition();
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    const w = this.w;
    if (hit.id === 'glider01' && w.springAttached && w.glider.onRail && !w.glider.crashed) return 'pull';
    if (hit.id === 'damper01' && hit.part === 'dial') return 'dial';
    if (hit.id === 'motor01' && hit.part === 'freq') return 'freq';
    if (hit.id === 'motor01' && hit.part === 'amp') return 'amp';
    if (hit.id === 'camera01') return 'tilt';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    const p = this.view?.toBench(k.sx, k.sy, G.axisZ);
    k.x0 = p?.x ?? 0;
    if (k.kind === 'pull') k.v0 = w.glider.x * 100;
    if (k.kind === 'dial') k.v0 = w.damper.dial;
    if (k.kind === 'freq') k.v0 = w.driver.freqHz;
    if (k.kind === 'amp') k.v0 = w.driver.ampCm;
    if (k.kind === 'tilt') k.v0 = w.camera.tiltDeg;
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'pull': {
        // La mano corre el carro lo mismo que corre el puntero sobre la guía.
        const p = v.toBench(sx, sy, G.axisZ);
        const dx = k.v0 + (p.x - k.x0);
        const r = this.dispatch({ type: 'pullGlider', dxCm: Math.round(dx * 10) / 10 });
        if (!r.ok) {
          this.run(r);
          this.knob = null;
          v.setOrbitEnabled(true);
          return;
        }
        this.pushTrail(k, r.value ?? dx);
        if (Math.abs(r.value ?? 0) > 8) this.hintOnce('f14.hint.bigAmp', 'warn');
        break;
      }
      case 'dial':
        this.dampingTo(k.v0 + (k.sy - sy) * 0.02);
        break;
      case 'freq':
        this.frequencyTo(k.v0 + (k.sy - sy) * 0.01);
        break;
      case 'amp':
        this.ampTo(k.v0 + (k.sy - sy) * 0.02);
        break;
      case 'tilt':
        this.run(this.dispatch({ type: 'tiltCamera', deg: k.v0 + (sx - k.sx) * 0.08 }));
        break;
    }
  }

  private pushTrail(k: Knob, value: number) {
    k.trail.push({ t: this.now, v: value });
    while (k.trail.length > 2 && this.now - k.trail[0].t > RELEASE_WINDOW + 0.1) k.trail.shift();
  }

  /** Velocidad de la mano al soltar (cm/s): pendiente de la historia reciente. */
  private releaseSpeed(k: Knob): number {
    const recent = k.trail.filter((p) => this.now - p.t <= RELEASE_WINDOW);
    if (recent.length < 2) return 0;
    const a = recent[0];
    const b = recent[recent.length - 1];
    return b.t - a.t > 1e-3 ? (b.v - a.v) / (b.t - a.t) : 0;
  }

  private endKnob(k: Knob) {
    if (k.kind === 'pull' && this.w.glider.held) {
      this.send({ type: 'releaseGlider', vCmS: Math.round(this.releaseSpeed(k) * 10) / 10 }, null);
    }
  }

  onKeyDown(key: string, shift: boolean): boolean {
    const k = key.toLowerCase();
    const h = this.held;
    if (h) {
      const step = shift ? 10 : 2;
      if (key === 'Enter') return this.drop(), true;
      if (key === 'Escape') return this.cancel(), true;
      const d = { ArrowLeft: [-step / 2, 0], ArrowRight: [step / 2, 0], ArrowUp: [0, step / 2], ArrowDown: [0, -step / 2] }[key];
      if (d) {
        h.x += d[0];
        h.y += d[1];
        return true;
      }
      return false;
    }
    switch (k) {
      case 'p': return this.readPosition(), true;
      case 'f': return this.readForce(), true;
      case 'c': return this.readPeak(), true;
      case 'v': return this.readSpeed(), true;
      case 's': return this.readSettle(), true;
      case 'x': return this.readSteady(), true;
      case 'b': return this.readDial(), true;
      case 'r': return this.toggleRecording(), true;
    }
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const ids = Object.values(this.w.objects).sort((a, b) => a.pose.x - b.pose.x || a.pose.y - b.pose.y).map((o) => o.id);
      const cur = this.host.getSelected();
      const i = cur ? ids.indexOf(cur) : -1;
      const next = ids[(i + (key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length];
      this.host.select(next);
      this.lab.camera?.focusObject(next, false);
      return true;
    }
    if (key === 'Enter') {
      const sel = this.host.getSelected();
      if (sel && this.grabbable(sel)) return this.grab(sel, true);
    }
    return false;
  }

  onKeyUp(): boolean {
    return false;
  }

  // ─────────────── Tomar y soltar (la tarjeta de calibración) ───────────────

  grabbable(id: string): boolean {
    return id === 'card01' && !gliderMovingF14(this.w);
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    if (this.w.camera.card && !this.dispatch({ type: 'placeCard', on: false }).ok) return false;
    const start = objRoom(this.w, id);
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: 0 }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    this.held = { id, kind: o.kind, z: Math.max(start.z, 6) + 8, curZ: start.z, x: start.x, y: start.y, keyboard, from };
    this.view?.setOrbitEnabled(false);
    this.host.onHeldChange?.(id);
    this.host.sound('click');
    return true;
  }

  drop() {
    const h = this.held;
    if (!h) return;
    this.held = null;
    this.view?.setOrbitEnabled(true);
    this.host.onHeldChange?.(null);
    const o = this.obj(h.id);
    if (!o) return;
    this.place(h, o.pose);
  }

  cancel() {
    const h = this.held;
    if (!h) return;
    this.held = null;
    this.view?.setOrbitEnabled(true);
    this.host.onHeldChange?.(null);
    this.release(h);
  }

  /** Devuelve la pieza a su lugar lógico (el dominio guarda dónde está cada cosa). */
  private release(h: HeldF) {
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support: 'bench' });
  }

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve a su lugar). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    if (id === 'card01' && Math.abs(p.x - G.eqX) < 14 && Math.abs(p.y - G.card.y) < 8) return 'rail01';
    return null;
  }

  /** Destino al soltar. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (h.id === 'card01' && target === 'rail01') return void this.send({ type: 'placeCard', on: true }, 'clink');
    this.host.sound('clink');
  }

  private restingIds(): string[] {
    return Object.keys(this.w.objects).filter((id) => id !== this.held?.id);
  }

  // ─────────────── Fotograma ───────────────

  frame(dt: number) {
    this.now += dt;
    const h = this.held;
    if (!h) this.dockTarget = null;
    if (!h || !this.obj(h.id) || !this.view) return;
    if (!h.keyboard && this.pointer) {
      const p = this.view.toBench(this.pointer.x, this.pointer.y, h.z);
      h.x = p.x;
      h.y = p.y;
    }
    const o = this.obj(h.id)!;
    // Lo que se lleva en la mano queda sobre la mesada y choca con los aparatos macizos (contrato común).
    const lim = clampToBench(h.x, h.y);
    let tx = lim.x;
    let ty = lim.y;
    const pushed = this.view.solidPush?.(h.id, o.pose, tx, ty, this.restingIds(), false, true);
    if (pushed) {
      tx = pushed.x;
      ty = pushed.y;
    }
    const kk = Math.min(1, dt * 16);
    const nx = o.pose.x + (tx - o.pose.x) * kk;
    const ny = o.pose.y + (ty - o.pose.y) * kk;
    h.curZ += (h.z - h.curZ) * Math.min(1, dt * 10);
    if (Math.hypot(nx - o.pose.x, ny - o.pose.y, h.curZ - o.pose.z) > 0.004) {
      this.dispatch({ type: 'setPose', id: h.id, pose: { x: nx, y: ny, z: h.curZ, rotationRad: 0 }, support: 'hand' });
    }
    this.dockTarget = this.targetFor(h.id, { x: nx, y: ny, z: h.curZ });
    if (this.pointer && !h.keyboard) {
      const W = this.view.viewW();
      if (this.pointer.x < 30) this.view.edgePan(-1, dt);
      else if (this.pointer.x > W - 30) this.view.edgePan(1, dt);
    }
  }

  /** ¿Hay un movimiento o un registro en curso? (el panel lo muestra). */
  busy(): boolean {
    const w = this.w;
    return gliderMovingF14(w) || drivingF14(w) || !!recordingF14(w);
  }
}
