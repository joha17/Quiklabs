/**
 * Interacción de F13: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - La masa se baja tirando del portamasas hacia abajo (el arrastre vertical sobre el plano del resorte da cuántos cm
 *   se desplazó) y se suelta al levantar el botón: la velocidad de la mano en los últimos 120 ms es la de la suelta
 *   (soltar quieto = 0; soltar arrastrando = empujón, F13-E03).
 * - El balín se separa arrastrándolo sobre el plano del transportador: el ángulo sale de la posición del puntero
 *   respecto del pivote y alejarlo del círculo del hilo lo saca del plano (componente transversal, péndulo cónico).
 * - Manivela del gato, altura de la fotopuerta y largo del hilo: arrastre vertical o rueda. Inclinación del sensor:
 *   arrastre horizontal sobre él.
 * - La protección se lleva en la mano: soltada sobre el sensor queda en anillo; en otro lugar, en la mesada. Lo que se
 *   lleva no atraviesa los aparatos macizos ni sale de la mesada.
 * - Clic en botones (registrador, balanza), pestillo del gancho, bases de los soportes, discos y aleta: el comando
 *   correspondiente. Clic en la regla o en el transportador: lectura con la dirección REAL de la cámara (paralaje).
 * - Clic y arrastre se distinguen por un umbral de 6 px. Los topes los decide el dominio: un rechazo avisa.
 */
import { clampToBench } from '../interaction/viewport';
import type { F13Host } from './host';
import type { F13Lab3D } from './F13Lab3D';
import type { F13Command, F13DispatchResult } from '../../simulation/f13-world/commands';
import type { F13ObjKind, F13World, GuardPos, Pose, RefPos } from '../../simulation/f13-world/types';
import { GEOF13 } from '../../simulation/f13-world/geometry';
import { recordingF13, springMovingF13, swingingF13, xEqF13 } from '../../simulation/f13-world/world';
import { eyePoint, homeOf, objRoom, type EyeKeyF13 } from './layout';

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
  kind: F13ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'pull' | 'swing' | 'jack' | 'gate' | 'length' | 'tilt';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  lastY: number;
  lastX: number;
  acc: number;
  moved: boolean;
  /** Punto de agarre sobre el plano de trabajo (cm de la sala) y valor inicial. */
  z0: number;
  v0: number;
  /** Historia reciente del gesto (s, valor): da la velocidad de la suelta. */
  trail: Array<{ t: number; v: number }>;
}

const CLICK_PX = 6;
const G = GEOF13;
/** Ventana de la velocidad de la suelta (s) y quietud mínima para soltar sin empujar. */
const RELEASE_WINDOW = 0.12;

export class F13Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F13 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Registro y cresta que se leen en la pantalla del registrador. */
  crest = { run: -1, n: 1 };
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F13Host, private lab: F13Lab3D) {}

  private get w(): F13World {
    return this.host.runtime.world;
  }

  private dispatch(c: F13Command): F13DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f13.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F13Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: G.pivot.x, y: -200, z: 60 };
  }

  /** Paralaje (°, con signo) entre la vista y la normal de la escala, medido a lo largo del eje en que la escala crece. */
  private parallax(p: { x: number; y: number; z: number }, axis: { x: number; y: number; z: number }) {
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.asin(Math.max(-1, Math.min(1, (v.x * axis.x + v.y * axis.y + v.z * axis.z) / len))) * 180) / Math.PI;
  }

  /** Regla: elevación de la vista sobre la marca (mirar desde arriba corta la regla, que está detrás del hilo, más
   *  abajo: lee de más). Transportador: desvío horizontal de la vista frente al pivote, a lo largo del arco. */
  viewOf(target: EyeKeyF13) {
    if (target === 'protractor01') return this.parallax(eyePoint(this.w, target), { x: 1, y: 0, z: 0 });
    return this.parallax(eyePoint(this.w, target), { x: 0, y: 0, z: 1 });
  }

  // ─────────────── Lecturas y botones ───────────────

  readEquilibrium() {
    const r = this.send({ type: 'readEquilibrium' });
    if (r.ok) this.host.onLens?.('logger01');
    return r;
  }

  /** Lee la cresta n del registro elegido (por defecto, el último). */
  readCrest(n = this.crest.n, run?: number) {
    const w = this.w;
    const id = run ?? (this.crest.run >= 0 && w.runs[this.crest.run] ? this.crest.run : w.runOrder[w.runOrder.length - 1]);
    const r = this.send({ type: 'readCrest', n, run: id });
    if (r.ok) this.host.onLens?.('logger01');
    return r;
  }

  readGate() {
    const r = this.send({ type: 'readGatePeriod' });
    if (r.ok) this.host.onLens?.('gate01');
    return r;
  }

  readAngle() {
    const r = this.send({ type: 'readAngle', viewDeg: this.viewOf('protractor01') });
    if (r.ok) this.host.onLens?.('protractor01');
    return r;
  }

  readScale(target: 'top' | 'bottom') {
    const r = this.send({ type: 'readScale', target, viewDeg: this.viewOf(target === 'top' ? 'scaleTop' : 'scaleBottom') });
    if (r.ok) this.host.onLens?.('scale01');
    return r;
  }

  readBalance() {
    const r = this.send({ type: 'readBalance' });
    if (r.ok) this.host.onLens?.('balance01');
    return r;
  }

  cycleRate() {
    const rates = this.w.params.rates;
    const i = rates.indexOf(this.w.sensor.rateHz);
    return this.send({ type: 'setRate', hz: rates[(i + 1) % rates.length] });
  }

  cycleRange() {
    return this.send({ type: 'setRange', idx: (this.w.sensor.rangeIdx + 1) % this.w.params.sensor.ranges.length });
  }

  cycleReference() {
    const order: RefPos[] = ['aside', 'near', 'far'];
    return this.send({ type: 'placeReference', pos: order[(order.indexOf(this.w.reference) + 1) % order.length] }, 'metal');
  }

  setGuard(pos: GuardPos) {
    return this.send({ type: 'setGuard', pos }, 'metal');
  }

  toggleRecording() {
    return this.send({ type: recordingF13(this.w) ? 'stopRecording' : 'startRecording' });
  }

  jackTo(cm: number) {
    return this.run(this.dispatch({ type: 'setJack', cm: Math.round(cm * 2) / 2 }));
  }

  gateTo(cm: number) {
    return this.run(this.dispatch({ type: 'setGateHeight', cm: Math.round(cm * 2) / 2 }));
  }

  lengthTo(cm: number) {
    return this.send({ type: 'setLength', cm: Math.round(cm * 2) / 2 }, null);
  }

  /** Con el pan vacío: el portamasas (si está en el soporte) y luego los discos; con algo encima, lo retira. */
  cycleBalance() {
    const w = this.w;
    if (w.balance.item) return this.send({ type: 'placeOnBalance', item: null }, 'clink');
    if (!w.spring.hanger) return this.send({ type: 'placeOnBalance', item: 'hanger' }, 'clink');
    return this.send({ type: 'placeOnBalance', item: 'disks' }, 'clink');
  }

  /** Masa quieta en el equilibrio, en movimiento o sostenida: el clic la detiene con la mano. */
  stopMass() {
    return this.send({ type: 'stopMass' }, null);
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
      this.knob = { kind, id: hit.id, sx, sy, lastY: sy, lastX: sx, acc: 0, moved: false, z0: 0, v0: 0, trail: [] };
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
    switch (this.hovered) {
      case 'jack01':
        this.jackTo(w.sensor.jackCm + notch * 0.5);
        return true;
      case 'gate01':
        this.gateTo(w.gate.z + notch * 0.5);
        return true;
      case 'pivot01':
        this.lengthTo(w.pendulum.L * 100 + notch * 0.5);
        return true;
    }
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, pestillo, bases, discos, escalas. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'stand01':
        if (part === 'hook') return this.send({ type: 'latchHook', on: !w.spring.latched }, 'metal');
        if (part === 'base') return this.send({ type: 'secureBase', stand: 'spring', on: !w.secured.spring }, 'metal');
        break;
      case 'spring01':
        if (!w.spring.onHook) return this.send({ type: 'hangSpring', on: true }, 'metal');
        if (!w.spring.hanger) return this.send({ type: 'hangSpring', on: false }, 'metal');
        break;
      case 'hanger01':
        if (!w.spring.hanger) return this.send({ type: 'attachHanger', on: true }, 'clink');
        if (part === 'disks' && !springMovingF13(w)) return this.send({ type: 'removeDisk' }, 'clink');
        if (springMovingF13(w) || w.spring.held) return this.stopMass();
        break;
      case 'rack01':
        if (part === 'disks') return this.send({ type: 'addDisk', offsetCm: 0 }, 'clink');
        if (part === 'hook' && w.spring.hanger && !w.spring.disks && !w.spring.vane) return this.send({ type: 'attachHanger', on: false }, 'clink');
        break;
      case 'vane01':
        return this.send({ type: 'fitVane', on: !w.spring.vane }, 'clink');
      case 'sensor01':
        return this.lab.camera?.focusObject(id, true);
      case 'guard01':
        if (w.sensor.guard !== 'off') return this.setGuard('off');
        return this.setGuard('ring');
      case 'ref01':
        return this.cycleReference();
      case 'logger01':
        if (part === 'rec') return this.toggleRecording();
        if (part === 'zero') return this.send({ type: 'zeroSensor' });
        if (part === 'cal') return this.send({ type: 'calibrateSensor' });
        if (part === 'range') return this.cycleRange();
        if (part === 'rate') return this.cycleRate();
        if (part === 'plugS') return this.send({ type: 'connectSensor', on: !w.sensor.connected }, 'clink');
        if (part === 'plugG') return this.send({ type: 'connectGate', on: !w.gate.connected }, 'clink');
        if (!recordingF13(w) && w.runOrder.length && springMovingF13(w)) return this.host.onLens?.('logger01');
        return this.readEquilibrium();
      case 'balance01':
        if (part === 'tare') return this.send({ type: 'tareBalance' });
        if (part === 'pan') return this.cycleBalance();
        return this.readBalance();
      case 'pstand01':
        if (part === 'base') return this.send({ type: 'secureBase', stand: 'pendulum', on: !w.secured.pendulum }, 'metal');
        break;
      case 'bob01':
        if (swingingF13(w) || w.pendulum.held) return this.send({ type: 'stopBob' }, null);
        break;
      case 'protractor01':
        return this.readAngle();
      case 'scale01':
        return this.readScale(part === 'bottom' ? 'bottom' : 'top');
      case 'gate01':
        return this.readGate();
      case 'jack01':
      case 'pivot01':
        return this.lab.camera?.focusObject(id, true);
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    const w = this.w;
    if (hit.id === 'hanger01' && w.spring.hanger && hit.part !== 'disks') return 'pull';
    if (hit.id === 'bob01') return 'swing';
    if (hit.id === 'jack01') return 'jack';
    if (hit.id === 'gate01') return 'gate';
    if (hit.id === 'pivot01') return 'length';
    if (hit.id === 'sensor01') return 'tilt';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    const wall = this.view?.toWall?.(k.sx, k.sy, k.kind === 'swing' ? G.pivot.y : G.axisY);
    k.z0 = wall?.z ?? 0;
    if (k.kind === 'pull') k.v0 = w.spring.held ? (w.spring.x - xEqF13(w)) * 100 : 0;
    if (k.kind === 'jack') k.v0 = w.sensor.jackCm;
    if (k.kind === 'gate') k.v0 = w.gate.z;
    if (k.kind === 'length') k.v0 = w.pendulum.L * 100;
    if (k.kind === 'tilt') k.v0 = w.sensor.tiltDeg;
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'pull': {
        // La mano baja el portamasas lo mismo que baja el puntero sobre el plano del resorte.
        const p = v.toWall?.(sx, sy, G.axisY);
        const dz = k.v0 + (p ? k.z0 - p.z : (sy - k.sy) * 0.1);
        const r = this.dispatch({ type: 'pullMass', dzCm: Math.round(dz * 10) / 10 });
        if (!r.ok) {
          this.run(r);
          this.knob = null;
          v.setOrbitEnabled(true);
          return;
        }
        this.pushTrail(k, r.value ?? dz);
        if ((r.value ?? 0) > 4.5) this.hintOnce('f13.hint.smallAmp', 'warn');
        break;
      }
      case 'swing': {
        // Ángulo del puntero respecto del pivote en el plano del transportador; fuera del círculo del hilo, cónico.
        const p = v.toWall?.(sx, sy, G.pivot.y);
        if (!p) break;
        const w = this.w;
        const dx = p.x - G.pivot.x;
        const dz = G.pivot.z - p.z;
        const ang = (Math.atan2(dx, Math.max(0.1, dz)) * 180) / Math.PI;
        const r = w.pendulum.L * 100;
        const off = (Math.hypot(dx, dz) - r) / r;
        const lateral = Math.abs(off) < 0.06 ? 0 : Math.max(-3, Math.min(3, (off - Math.sign(off) * 0.06) * 30));
        const res = this.dispatch({ type: 'pullBob', angleDeg: Math.round(ang * 10) / 10, lateralDeg: Math.round(lateral * 10) / 10 });
        this.pushTrail(k, res.value ?? ang);
        if (lateral !== 0) this.hintOnce('f13.hint.plane', 'warn');
        break;
      }
      case 'jack':
        this.jackTo(k.v0 + (k.sy - sy) * 0.12);
        break;
      case 'gate':
        this.gateTo(k.v0 + (k.sy - sy) * 0.15);
        break;
      case 'length':
        this.lengthTo(k.v0 + (sy - k.sy) * 0.2);
        break;
      case 'tilt':
        this.run(this.dispatch({ type: 'tiltSensor', deg: k.v0 + (sx - k.sx) * 0.08 }));
        break;
    }
    k.lastX = sx;
    k.lastY = sy;
  }

  private pushTrail(k: Knob, value: number) {
    k.trail.push({ t: this.now, v: value });
    while (k.trail.length > 2 && this.now - k.trail[0].t > RELEASE_WINDOW + 0.1) k.trail.shift();
  }

  /** Velocidad de la mano al soltar (unidades del gesto por segundo): pendiente de la historia reciente. */
  private releaseSpeed(k: Knob): number {
    const recent = k.trail.filter((p) => this.now - p.t <= RELEASE_WINDOW);
    if (recent.length < 2) return 0;
    const a = recent[0];
    const b = recent[recent.length - 1];
    return b.t - a.t > 1e-3 ? (b.v - a.v) / (b.t - a.t) : 0;
  }

  private endKnob(k: Knob) {
    if (k.kind === 'pull' && this.w.spring.held) {
      // dz crece hacia abajo; la velocidad del dominio es la de la elongación (positiva hacia abajo).
      this.send({ type: 'releaseMass', vCmS: Math.round(this.releaseSpeed(k) * 10) / 10 }, null);
    }
    if (k.kind === 'swing' && this.w.pendulum.held) {
      this.send({ type: 'releaseBob', vDegS: Math.round(this.releaseSpeed(k) * 10) / 10 }, null);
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
      case 'e': return this.readEquilibrium(), true;
      case 'c': return this.readCrest(), true;
      case 'g': return this.readGate(), true;
      case 'a': return this.readAngle(), true;
      case 't': return this.readScale('top'), true;
      case 'y': return this.readScale('bottom'), true;
      case 'b': return this.readBalance(), true;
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

  // ─────────────── Tomar y soltar (la protección) ───────────────

  grabbable(id: string): boolean {
    return id === 'guard01' && !this.w.spring.fallen;
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    if (this.w.sensor.guard !== 'off' && !this.dispatch({ type: 'setGuard', pos: 'off' }).ok) return false;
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

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve a la mesada). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    if (id === 'guard01' && Math.abs(p.x - G.axisX) < 8 && Math.abs(p.y - G.axisY) < 8) return 'sensor01';
    return null;
  }

  /** Destino al soltar. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (h.id === 'guard01' && target === 'sensor01') return void this.setGuard('ring');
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
    if (this.dockTarget === 'sensor01' && springMovingF13(this.w)) this.hintOnce('f13.hint.guard', 'warn');
  }

  /** ¿Hay un movimiento o un registro en curso? (el panel lo muestra). */
  busy(): boolean {
    const w = this.w;
    return springMovingF13(w) || swingingF13(w) || !!recordingF13(w);
  }
}
