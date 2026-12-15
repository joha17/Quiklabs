/**
 * Interacción de F22: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Fuente: interruptor de salida, conmutador de polaridad y paro de emergencia con clic; la perilla de corriente con
 *   arrastre vertical o rueda. Amperímetro: clic en el selector cambia el rango, en la pantalla lee.
 * - Cables: clic en la clavija de un cable (rojo, negro o azul) lo toma; clic en un borne (A del amperímetro,
 *   portaplacas, bornes del goniómetro o − de la fuente) lo enchufa; clic en una clavija floja la aprieta.
 * - Balanza: botón de tara y lectura. Imanes: clic en la caja agrega un par, clic en el portaimanes quita uno.
 * - Soporte en T: el brazo sube o baja con arrastre vertical (o rueda); la base se corre con arrastre en profundidad;
 *   la traba del portaplacas con clic. Gradilla: clic en una placa la monta (o la devuelve si ya está montada).
 * - Regla: se lee con la dirección REAL de la cámara (paralaje). Teslámetro: tomas, cero, rango y lectura; la sonda
 *   pasa de su pinza al entrehierro de la balanza, al del electroimán y de vuelta con clics.
 * - Electroimán: control con encendido, polaridad y perilla del campo. Goniómetro: traba con clic y giro con arrastre
 *   horizontal sobre el dial. Sensor: toma, cero, fuerza y torque. Soporte de piezas: clic en la varilla o la espira.
 * - Termómetro IR: se toma en la mano (no atraviesa aparatos ni sale de la mesada); clic, lee el conductor montado.
 * Clic y arrastre se distinguen por un umbral de 6 px.
 */
import { clampToBench } from '../interaction/viewport';
import type { F22Host, F22Lens } from './host';
import type { F22Lab3D } from './F22Lab3D';
import type { F22Command, F22DispatchResult } from '../../simulation/f22-world/commands';
import type { F22ObjKind, F22World, LeadId, LeadTarget, PlateId, Pose, ProbeAt } from '../../simulation/f22-world/types';
import { GEOF22, PLATE_IDS } from '../../simulation/f22-world/geometry';
import { currentOnF22 } from '../../simulation/f22-world/world';
import { eyePoint, homeOf, objRoom, type EyeKeyF22 } from './layout';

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
  kind: F22ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'current' | 'field' | 'arm' | 'align' | 'angle';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  /** Punto de agarre (cm de la sala) y valor inicial. */
  x0: number;
  v0: number;
}

const CLICK_PX = 6;
const G = GEOF22;
const round = (v: number, step: number) => Math.round(v / step) * step;
const PROBE_NEXT: Record<ProbeAt, ProbeAt> = { rest: 'gap', gap: 'em', em: 'rest' };

export class F22Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F22 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Cable tomado (se enchufa con el próximo clic en un borne). */
  activeLead: LeadId | null = null;
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F22Host, private lab: F22Lab3D) {}

  private get w(): F22World {
    return this.host.runtime.world;
  }

  private dispatch(c: F22Command): F22DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f22.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F22Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: G.gap.x, y: -200, z: 60 };
  }

  /** Paralaje (°, con signo) entre la vista y la normal de la escala, medido a lo largo del eje en que la escala crece. */
  private parallax(p: { x: number; y: number; z: number }, axis: { x: number; y: number; z: number }) {
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.asin(Math.max(-1, Math.min(1, (v.x * axis.x + v.y * axis.y + v.z * axis.z) / len))) * 180) / Math.PI;
  }

  /** Regla: la escala crece a lo largo de x; mirar de costado corre la lectura. */
  viewOf(target: EyeKeyF22) {
    return this.parallax(eyePoint(this.w, target), { x: 1, y: 0, z: 0 });
  }

  // ─────────────── Lecturas y mandos ───────────────

  private lens(r: F22DispatchResult, target: F22Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readCurrent() {
    return this.lens(this.send({ type: 'readCurrent' }), 'ammeter01');
  }

  readMass() {
    return this.lens(this.send({ type: 'readMass' }), 'balance01');
  }

  readField() {
    return this.lens(this.send({ type: 'readField' }), 'tesla01');
  }

  readForce() {
    return this.lens(this.send({ type: 'readForce' }), 'fsensor01');
  }

  readTorque() {
    return this.lens(this.send({ type: 'readTorque' }), 'fsensor01');
  }

  readAngle() {
    return this.lens(this.send({ type: 'readAngle' }), 'stage01');
  }

  readTemperature() {
    return this.send({ type: 'readTemperature' });
  }

  /** Regla bajo la placa montada, con la vista real. */
  readRuler() {
    const viewDeg = Math.round(this.viewOf('ruler:plate') * 10) / 10;
    return this.lens(this.send({ type: 'readRuler', viewDeg }), 'ruler');
  }

  currentTo(a: number) {
    return this.run(this.dispatch({ type: 'setCurrent', a: Math.max(0, Math.min(this.w.params.source.iMax, round(a, 0.01))) }));
  }

  fieldTo(t: number) {
    return this.run(this.dispatch({ type: 'setField', t: Math.max(0, Math.min(this.w.params.em.bMax, round(t, 0.001))) }));
  }

  armTo(z: number) {
    return this.run(this.dispatch({ type: 'setArm', z: round(z, 0.05) }));
  }

  alignTo(dy: number) {
    return this.run(this.dispatch({ type: 'alignStand', dy: round(dy, 0.02) }));
  }

  angleTo(deg: number) {
    return this.run(this.dispatch({ type: 'setAngle', deg: round(deg, 1) }));
  }

  /** Toma un cable (o aprieta su clavija si está floja). */
  takeLead(lead: LeadId) {
    const l = this.w.leads[lead];
    if (l.to && !l.tight) return this.send({ type: 'tightenLead', lead }, 'clink');
    this.activeLead = this.activeLead === lead ? null : lead;
    if (this.activeLead) this.hintOnce('f22.hint.lead');
    this.host.sound('click');
    return { ok: true };
  }

  /** Enchufa el cable tomado en un borne (o lo quita si ya estaba ahí). */
  plug(to: Exclude<LeadTarget, null>) {
    const lead = to === 'ammeter' ? 'red' : this.activeLead ?? (to === 'srcMinus' ? 'black' : null);
    if (!lead) {
      this.hintOnce('f22.hint.takeLead');
      return { ok: false };
    }
    const cur = this.w.leads[lead].to;
    const r = this.send({ type: 'connectLead', lead, to: cur === to ? null : to }, 'clink');
    if (r.ok) this.activeLead = null;
    return r;
  }

  /** Monta la placa elegida (o la devuelve a la gradilla si ya estaba montada). */
  plate(p: PlateId) {
    return this.send({ type: 'mountPlate', plate: this.w.stand.plate === p ? null : p }, 'clink');
  }

  /** Monta la varilla o la espira en el goniómetro (o la quita). */
  mount(m: 'rod' | 'loop') {
    return this.send({ type: 'mountStage', mount: this.w.stage.mount === m ? null : m }, 'metal');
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
      this.knob = { kind, id: hit.id, sx, sy, moved: false, x0: 0, v0: 0 };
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
    const h = this.hovered;
    const part = this.hoveredPart;
    if (h === 'source01' && part === 'knob') return this.currentTo(w.source.iSet + notch * 0.05), true;
    if (h === 'fieldctl01' && part === 'knob') return this.fieldTo(w.em.bSet + notch * 0.005), true;
    if (h === 'stand01' && part === 'arm') return this.armTo(w.stand.armZ + notch * 0.2), true;
    if (h === 'stage01' && part === 'dial') return this.angleTo(w.stage.theta + notch * 5), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, trabas, tomas, bornes. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'source01':
        if (part === 'power') return this.send({ type: 'sourceOutput', on: !w.source.output });
        if (part === 'polarity') return this.send({ type: 'setPolarity', p: w.source.polarity === 1 ? -1 : 1 });
        if (part === 'estop') return this.send({ type: 'emergencyStop' }, 'metal');
        if (part === 'minus') return this.plug('srcMinus');
        if (part === 'plus') return this.takeLead('red');
        return this.host.onLens?.('source01');
      case 'ammeter01':
        if (part === 'range') return this.send({ type: 'setAmmeterRange', idx: (w.ammeter.rangeIdx + 1) % w.params.ammeter.ranges.length });
        if (part === 'jackA') return this.plug('ammeter');
        if (part === 'jackCom') return this.takeLead('black');
        return this.readCurrent();
      case 'leads01':
        if (part === 'red' || part === 'black' || part === 'blue') return this.takeLead(part);
        break;
      case 'balance01':
        if (part === 'tare') return this.send({ type: 'tareBalance' });
        return this.readMass();
      case 'magnets01':
        if (part === 'flip') return this.send({ type: 'flipMagnets' }, 'metal');
        return this.send({ type: 'setMagnets', n: w.magnets.n - 1 }, 'metal');
      case 'magbox01':
        return this.send({ type: 'setMagnets', n: w.magnets.n + 1 }, 'metal');
      case 'stand01':
        if (part === 'clamp') return this.send({ type: 'clampPlate', on: !w.stand.clamped }, 'metal');
        if (part === 'jack') return this.plug('holder');
        break;
      case 'plate01':
        if (w.stand.plate) return this.send({ type: 'clampPlate', on: !w.stand.clamped }, 'metal');
        break;
      case 'rack01':
        if (part && part.startsWith('slot')) {
          const p = part.slice(4) as PlateId;
          if (PLATE_IDS.includes(p)) return this.plate(p);
        }
        break;
      case 'ruler01':
        return this.readRuler();
      case 'tesla01':
        if (part === 'plug') return this.send({ type: 'connectProbe', on: !w.probe.connected }, 'clink');
        if (part === 'zero') return this.send({ type: 'zeroProbe' });
        if (part === 'range') return this.send({ type: 'setProbeRange', idx: (w.probe.rangeIdx + 1) % w.params.probe.ranges.length });
        return this.readField();
      case 'probe01':
        if (part === 'flip') return this.send({ type: 'flipProbe' }, 'click');
        return this.send({ type: 'placeProbe', at: PROBE_NEXT[w.probe.at] }, 'clink');
      case 'fieldctl01':
        if (part === 'power') return this.send({ type: 'emPower', on: !w.em.on });
        if (part === 'polarity') return this.send({ type: 'setEmPolarity', p: w.em.polarity === 1 ? -1 : 1 });
        return this.host.onLens?.('tesla01');
      case 'stage01':
        if (part === 'lock') return this.send({ type: 'lockStage', on: !w.stage.locked }, 'metal');
        if (part === 'jacks') return this.plug('stage');
        return this.readAngle();
      case 'fsensor01':
        if (part === 'plug') return this.send({ type: 'connectSensor', on: !w.fsensor.connected }, 'clink');
        if (part === 'zero') return this.send({ type: 'zeroSensor' });
        if (part === 'torque' || w.stage.mount === 'loop') return this.readTorque();
        return this.readForce();
      case 'rod01':
        return this.mount('rod');
      case 'loop01':
        return this.mount('loop');
      case 'mountrack01':
        if (part === 'rod' || part === 'loop') return this.mount(part);
        break;
      case 'thermo01':
        return this.readTemperature();
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    if (hit.id === 'source01' && hit.part === 'knob') return 'current';
    if (hit.id === 'fieldctl01' && hit.part === 'knob') return 'field';
    if (hit.id === 'stand01' && hit.part === 'arm') return 'arm';
    if (hit.id === 'stand01' && hit.part === 'base') return 'align';
    if (hit.id === 'stage01' && hit.part === 'dial') return 'angle';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    if (k.kind === 'current') k.v0 = w.source.iSet;
    if (k.kind === 'field') k.v0 = w.em.bSet;
    if (k.kind === 'arm') {
      k.v0 = w.stand.armZ;
      k.x0 = this.view?.toWall?.(k.sx, k.sy, G.gap.y).z ?? w.stand.armZ;
      this.hintOnce('f22.hint.arm');
    }
    if (k.kind === 'align') {
      k.v0 = w.stand.dy;
      k.x0 = this.view?.toBench(k.sx, k.sy, G.stand.h).y ?? 0;
    }
    if (k.kind === 'angle') {
      k.v0 = w.stage.theta;
      if (w.stage.locked) this.hintOnce('f22.hint.unlock', 'warn');
    }
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'current':
        this.currentTo(k.v0 + (k.sy - sy) * 0.01);
        break;
      case 'field':
        this.fieldTo(k.v0 + (k.sy - sy) * 0.001);
        break;
      case 'arm': {
        // Control fino: el brazo baja la mitad de lo que baja la mano.
        const z = v.toWall?.(sx, sy, G.gap.y).z;
        this.armTo(z !== undefined ? k.v0 + (z - k.x0) * 0.5 : k.v0 + (k.sy - sy) * 0.03);
        break;
      }
      case 'align': {
        const y = v.toBench(sx, sy, G.stand.h).y;
        this.alignTo(k.v0 + (y - k.x0) * 0.25);
        break;
      }
      case 'angle':
        this.angleTo(k.v0 + (sx - k.sx) * 0.5);
        break;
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
      case 'i': return this.readCurrent(), true;
      case 'm': return this.readMass(), true;
      case 'b': return this.readField(), true;
      case 'f': return this.readForce(), true;
      case 't': return this.readTorque(), true;
      case 'o': return this.send({ type: 'sourceOutput', on: !this.w.source.output }), true;
      case 'e': return this.send({ type: 'emergencyStop' }, 'metal'), true;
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

  // ─────────────── Tomar y soltar (termómetro IR) ───────────────

  grabbable(id: string): boolean {
    return id === 'thermo01';
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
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
    // El termómetro vuelve a su lugar; si se soltó junto a un conductor caliente, lo lee.
    this.release(h);
    this.host.sound('clink');
  }

  cancel() {
    const h = this.held;
    if (!h) return;
    this.held = null;
    this.view?.setOrbitEnabled(true);
    this.host.onHeldChange?.(null);
    this.release(h);
  }

  private release(h: HeldF) {
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support: 'bench' });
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
    if (this.pointer && !h.keyboard) {
      const W = this.view.viewW();
      if (this.pointer.x < 30) this.view.edgePan(-1, dt);
      else if (this.pointer.x > W - 30) this.view.edgePan(1, dt);
    }
  }

  /** ¿Circula corriente o hay campo? (el panel lo muestra). */
  busy(): boolean {
    const w = this.w;
    return w.source.output || currentOnF22(w) || w.em.on || Math.abs(w.em.b) > 0.002;
  }
}
