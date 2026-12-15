/**
 * Interacción de F21: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Brújula, imán y bloque de acero: se toman con arrastre y se sueltan sobre el tablero (brújula, imán) o la mesada
 *   (acero). Con el imán en la mano o sobre el tablero, la rueda lo gira de a 15°. Clic en la brújula: lectura con la
 *   dirección REAL de la vista (paralaje si no se mira desde arriba).
 * - Sonda 1: el carro se arrastra sobre la cuadrícula; arrastre horizontal del vástago la gira (eje de medida), la
 *   rueda la inclina de a 15°; clic en el vástago pone o quita la funda de mu-metal.
 * - Sonda 2: el soporte corre por el eje de la bobina (arrastre); clic en la varilla pone o quita la funda; arrastre
 *   horizontal de la varilla la gira.
 * - Inclinómetro: arrastre horizontal del anillo lo gira en azimut; clic en el anillo, lectura (paralaje según la
 *   vista); clic en el selector, cambia el sitio.
 * - Tablero: clic en una pata nivela o desnivela. Marco: arrastre sobre una barra enrolla o desenrolla un lado;
 *   bornes A y B con clic; la base lee el contador. Inversor: clic cambia de posición (+, 0, −).
 * - Teslámetro y fuente: botones y perillas sobre el frente (arrastre vertical o rueda en las perillas).
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F21Host, F21Lens } from './host';
import type { F21Lab3D } from './F21Lab3D';
import type { F21Command, F21DispatchResult } from '../../simulation/f21-world/commands';
import type { F21ObjKind, F21World, Pose, ProbeId } from '../../simulation/f21-world/types';
import { GEOF21, gridTop, mapZ } from '../../simulation/f21-world/geometry';
import { energizedF21 } from '../../simulation/f21-world/world';
import { DEG, dipNormal, eyePoint, homeOf, objRoom } from './layout';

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
  kind: F21ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
  /** Giro del imán en la mano (°). */
  deg: number;
}

type KnobKind = 'carriage' | 'yaw1' | 'yaw2' | 'probe2' | 'dip' | 'wind' | 'iKnob' | 'vKnob';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  /** Punto de agarre sobre el plano de trabajo (cm de la sala) y valores iniciales. */
  x0: number;
  y0: number;
  v0: number;
  v1: number;
  /** Lados enrollados durante el arrastre. */
  steps: number;
}

const CLICK_PX = 6;
const G = GEOF21;
const round = (v: number, step: number) => Math.round(v / step) * step;
/** Píxeles de arrastre por lado enrollado. */
const WIND_PX = 28;

export class F21Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F21 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Última posición no nula del inversor (el clic alterna + → 0 → − → 0 → +). */
  private lastPolarity = 1;
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F21Host, private lab: F21Lab3D) {}

  private get w(): F21World {
    return this.host.runtime.world;
  }

  private dispatch(c: F21Command): F21DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f21.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F21Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: G.grid.cx, y: -200, z: 60 };
  }

  /**
   * Paralaje (°, con signo) de la vista respecto de la normal de un limbo: ángulo entre la línea de visión y la normal,
   * con el signo de su componente a lo largo de `axis` (el sentido en que crece la escala bajo la aguja).
   */
  private parallax(p: { x: number; y: number; z: number }, normal: { x: number; y: number; z: number }, axis: { x: number; y: number; z: number }) {
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    const along = Math.abs(v.x * normal.x + v.y * normal.y + v.z * normal.z) / len;
    const off = (Math.acos(Math.max(-1, Math.min(1, along))) * 180) / Math.PI;
    const side = v.x * axis.x + v.y * axis.y + v.z * axis.z;
    return side < 0 ? -off : off;
  }

  /** Brújula: se mira desde arriba (normal z). Dip: normal horizontal al anillo. */
  viewOf(target: 'compass01' | 'dip01') {
    const w = this.w;
    const p = eyePoint(w, target);
    if (target === 'compass01') return this.parallax(p, { x: 0, y: 0, z: 1 }, { x: 1, y: 0, z: 0 });
    const n = dipNormal(w);
    return this.parallax(p, n, { x: 0, y: 0, z: 1 });
  }

  // ─────────────── Lecturas y botones ───────────────

  private lens(r: F21DispatchResult, target: F21Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readCompass() {
    const viewDeg = Math.round(this.viewOf('compass01') * 10) / 10;
    return this.lens(this.send({ type: 'readCompass', viewDeg }), 'compass01');
  }

  readDip() {
    const viewDeg = Math.round(this.viewOf('dip01') * 10) / 10;
    return this.lens(this.send({ type: 'readDip', viewDeg }), 'dip01');
  }

  readField(id: ProbeId) {
    return this.lens(this.send({ type: 'readField', id }), 'teslameter01');
  }

  readCurrent() {
    return this.lens(this.send({ type: 'readCurrent' }), 'ammeter01');
  }

  readTemperature() {
    return this.lens(this.send({ type: 'readTemperature' }), 'thermo01');
  }

  readTurns() {
    return this.lens(this.send({ type: 'readTurns' }), 'frame01');
  }

  cycleRange() {
    return this.send({ type: 'setRange', idx: (this.w.tesla.rangeIdx + 1) % this.w.params.tesla.ranges.length });
  }

  cycleSite() {
    const sites = Object.keys(this.w.params.sites);
    return this.send({ type: 'setSite', site: sites[(sites.indexOf(this.w.params.site) + 1) % sites.length] }, 'clink');
  }

  /** Inversor: + → 0 → − → 0 → + (pasa siempre por el centro). */
  cyclePolarity() {
    const p = this.w.coil.polarity;
    if (p !== 0) {
      this.lastPolarity = p;
      return this.send({ type: 'setPolarity', sign: 0 }, 'metal');
    }
    return this.send({ type: 'setPolarity', sign: this.lastPolarity === 1 ? -1 : 1 }, 'metal');
  }

  currentTo(a: number) {
    return this.run(this.dispatch({ type: 'setCurrent', a: Math.max(0, Math.min(this.w.params.supply.iMax, round(a, 0.01))) }));
  }

  voltageTo(v: number) {
    return this.run(this.dispatch({ type: 'setVoltage', v: Math.max(0, Math.min(this.w.params.supply.vMax, round(v, 0.1))) }));
  }

  yawTo(id: ProbeId, deg: number) {
    return this.run(this.dispatch({ type: 'rotateProbe', id, yawDeg: ((round(deg, 1) % 360) + 360) % 360 }));
  }

  pitchTo(id: ProbeId, deg: number) {
    return this.run(this.dispatch({ type: 'tiltProbe', id, pitchDeg: Math.max(-90, Math.min(90, round(deg, 1))) }));
  }

  /** Gira el imán sobre el tablero de a `step` grados (sin moverlo de lugar). */
  turnMagnet(step: number) {
    const m = this.w.magnet;
    if (!m.onGrid) return { ok: false };
    return this.send({ type: 'placeMagnet', onGrid: true, gx: m.gx, gy: m.gy, deg: (((m.deg + step) % 360) + 360) % 360 }, 'clink');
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
      this.knob = { kind, id: hit.id, sx, sy, moved: false, x0: 0, y0: 0, v0: 0, v1: 0, steps: 0 };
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
    if (this.held?.id === 'magnet01') {
      this.held.deg = (((this.held.deg + notch * 15) % 360) + 360) % 360;
      return true;
    }
    const h = this.hovered;
    const part = this.hoveredPart;
    if (h === 'magnet01' && w.magnet.onGrid) return this.turnMagnet(notch * 15), true;
    if (h === 'probe1' && (part === 'stem' || part === 'sleeve')) return this.pitchTo('p1', w.probes.p1.pitchDeg + notch * 15), true;
    if (h === 'probe2' && (part === 'stick' || part === 'sleeve')) return this.pitchTo('p2', w.probes.p2.pitchDeg + notch * 15), true;
    if (h === 'supply01' && part === 'iKnob') return this.currentTo(w.supply.iSet + notch * 0.05), true;
    if (h === 'supply01' && part === 'vKnob') return this.voltageTo(w.supply.vSet + notch * 0.5), true;
    if (h === 'dip01' && part === 'ring') return this.send({ type: 'rotateDip', deg: w.dip.betaDeg + notch * 5 }, null), true;
    if (h === 'frame01' && part?.startsWith('bar')) return this.send({ type: 'windSide', dir: notch > 0 ? 1 : -1 }, 'clink'), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, bornes, lecturas. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'compass01':
        return this.readCompass();
      case 'dip01':
        if (part === 'site') return this.cycleSite();
        if (part === 'ring' || part === 'base') return this.readDip();
        break;
      case 'grid01':
        if (part?.startsWith('foot')) return this.send({ type: 'levelGrid', on: !w.gridLevel }, 'metal');
        break;
      case 'probe1':
        if (part === 'stem' || part === 'sleeve') return this.send({ type: 'sleeveProbe', id: 'p1', on: !w.probes.p1.sleeve }, 'clink');
        break;
      case 'probe2':
        if (part === 'stick' || part === 'sleeve') return this.send({ type: 'sleeveProbe', id: 'p2', on: !w.probes.p2.sleeve }, 'clink');
        break;
      case 'teslameter01':
        if (part === 'power') return this.send({ type: 'teslaPower', on: !w.tesla.on });
        if (part === 'range') return this.cycleRange();
        if (part === 'zero1') return this.send({ type: 'zeroProbe', id: 'p1' });
        if (part === 'zero2') return this.send({ type: 'zeroProbe', id: 'p2' });
        if (part === 'read1') return this.readField('p1');
        if (part === 'read2') return this.readField('p2');
        if (part === 'plug1') return this.send({ type: 'connectProbe', id: 'p1', on: !w.probes.p1.connected }, 'clink');
        if (part === 'plug2') return this.send({ type: 'connectProbe', id: 'p2', on: !w.probes.p2.connected }, 'clink');
        return this.host.onLens?.('teslameter01');
      case 'frame01':
        if (part === 'termA') return this.send({ type: 'connectLead', end: 'a', on: !w.coil.leadA }, 'clink');
        if (part === 'termB') return this.send({ type: 'connectLead', end: 'b', on: !w.coil.leadB }, 'clink');
        if (part === 'base' || part === 'counter') return this.readTurns();
        break;
      case 'spool01':
        return this.send({ type: 'windSide', dir: 1 }, 'clink');
      case 'reverser01':
        return this.cyclePolarity();
      case 'ammeter01':
        return this.readCurrent();
      case 'thermo01':
        return this.readTemperature();
      case 'supply01':
        if (part === 'power') return this.send({ type: 'supplyPower', on: !w.supply.on });
        return this.host.onLens?.('supply01');
      case 'magnet01':
        if (w.magnet.onGrid) return this.turnMagnet(90);
        break;
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    const p = hit.part;
    if (hit.id === 'probe1' && (p === 'carriage' || p === 'bridge')) return 'carriage';
    if (hit.id === 'probe1' && (p === 'stem' || p === 'sleeve')) return 'yaw1';
    if (hit.id === 'probe2' && (p === 'holder' || p === 'rail')) return 'probe2';
    if (hit.id === 'probe2' && (p === 'stick' || p === 'sleeve')) return 'yaw2';
    if (hit.id === 'dip01' && p === 'ring') return 'dip';
    if (hit.id === 'frame01' && p?.startsWith('bar')) return 'wind';
    if (hit.id === 'supply01' && p === 'iKnob') return 'iKnob';
    if (hit.id === 'supply01' && p === 'vKnob') return 'vKnob';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    const p = this.view?.toBench(k.sx, k.sy, k.kind === 'carriage' ? mapZ : k.kind === 'probe2' ? G.frame.cz : 0);
    k.x0 = p?.x ?? 0;
    k.y0 = p?.y ?? 0;
    if (k.kind === 'carriage') {
      k.v0 = w.carriage.gx;
      k.v1 = w.carriage.gy;
      this.hintOnce('f21.hint.carriage');
    }
    if (k.kind === 'yaw1') k.v0 = w.probes.p1.yawDeg;
    if (k.kind === 'yaw2') k.v0 = w.probes.p2.yawDeg;
    if (k.kind === 'probe2') k.v0 = w.probe2S;
    if (k.kind === 'dip') k.v0 = w.dip.betaDeg;
    if (k.kind === 'iKnob') k.v0 = w.supply.iSet;
    if (k.kind === 'vKnob') k.v0 = w.supply.vSet;
    if (k.kind === 'wind') this.hintOnce('f21.hint.wind');
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'carriage': {
        const p = v.toBench(sx, sy, mapZ);
        this.run(this.dispatch({ type: 'moveCarriage', gx: round(k.v0 + (p.x - k.x0), 0.5), gy: round(k.v1 + (p.y - k.y0), 0.5) }));
        break;
      }
      case 'yaw1':
        this.yawTo('p1', k.v0 + (sx - k.sx) * 0.5);
        break;
      case 'yaw2':
        this.yawTo('p2', k.v0 + (sx - k.sx) * 0.5);
        break;
      case 'probe2': {
        const p = v.toBench(sx, sy, G.frame.cz);
        this.run(this.dispatch({ type: 'moveProbe2', s: round(k.v0 + (p.y - k.y0), 0.5) }));
        break;
      }
      case 'dip':
        this.run(this.dispatch({ type: 'rotateDip', deg: round(k.v0 + (sx - k.sx) * 0.5, 1) }));
        break;
      case 'wind': {
        // Cada WIND_PX de arrastre horizontal enrolla (derecha) o desenrolla (izquierda) un lado del marco.
        const want = Math.trunc((sx - k.sx) / WIND_PX);
        while (k.steps !== want) {
          const dir = want > k.steps ? 1 : -1;
          if (!this.send({ type: 'windSide', dir }, 'clink').ok) {
            k.steps = want;
            break;
          }
          k.steps += dir;
        }
        break;
      }
      case 'iKnob':
        this.currentTo(k.v0 + (k.sy - sy) * 0.01);
        break;
      case 'vKnob':
        this.voltageTo(k.v0 + (k.sy - sy) * 0.05);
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
      if (k === 'r' && h.id === 'magnet01') return (h.deg = (h.deg + 15) % 360), true;
      const d = { ArrowLeft: [-step / 2, 0], ArrowRight: [step / 2, 0], ArrowUp: [0, step / 2], ArrowDown: [0, -step / 2] }[key];
      if (d) {
        h.x += d[0];
        h.y += d[1];
        return true;
      }
      return false;
    }
    switch (k) {
      case 'b': return this.readCompass(), true;
      case 'd': return this.readDip(), true;
      case 'h': return this.readField('p1'), true;
      case 'g': return this.readField('p2'), true;
      case 'a': return this.readCurrent(), true;
      case 'n': return this.readTurns(), true;
      case 't': return this.readTemperature(), true;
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

  // ─────────────── Tomar y soltar (brújula, imán, acero) ───────────────

  grabbable(id: string): boolean {
    return id === 'compass01' || id === 'magnet01' || id === 'iron01';
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    const w = this.w;
    const start = objRoom(w, id);
    const deg = w.magnet.onGrid ? w.magnet.deg : 0;
    // Lo que estaba sobre el tablero vuelve a su lugar lógico al tomarlo (el imán, con su armadura, no da campo
    // exterior mientras se lleva; la brújula deja de estar sobre el tablero).
    if (id === 'compass01' && w.compass.onGrid && !this.dispatch({ type: 'placeCompass', onGrid: false }).ok) return false;
    if (id === 'magnet01' && w.magnet.onGrid && !this.dispatch({ type: 'placeMagnet', onGrid: false }).ok) return false;
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: deg * DEG }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    const lift = id === 'iron01' ? 3 : gridTop + 4;
    this.held = { id, kind: o.kind, z: Math.max(start.z, 0) + lift, curZ: start.z, x: start.x, y: start.y, keyboard, from, deg };
    this.view?.setOrbitEnabled(false);
    this.host.onHeldChange?.(id);
    this.host.sound('click');
    if (id === 'magnet01') this.hintOnce('f21.hint.magnetTurn');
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
    const support = h.id === 'magnet01' ? 'tray' : 'bench';
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support });
  }

  /** ¿El punto cae sobre la cuadrícula útil? Devuelve las coordenadas de la cuadrícula (cm) o null. */
  private onGrid(p: { x: number; y: number }) {
    const gx = p.x - G.grid.cx;
    const gy = p.y - G.grid.cy;
    return Math.abs(gx) <= G.grid.lim + 1 && Math.abs(gy) <= G.grid.lim + 1 ? { gx: round(gx, 0.5), gy: round(gy, 0.5) } : null;
  }

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve a su lugar). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    if ((id === 'compass01' || id === 'magnet01') && this.onGrid(p)) return 'grid01';
    if (id === 'magnet01' && p.x > G.tray.x0 && p.x < G.tray.x1 && p.y > G.tray.y0 && p.y < G.tray.y1) return 'tray01';
    if (id === 'iron01') return 'bench';
    return null;
  }

  /** Destino al soltar. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    const g = this.onGrid(p);
    if (h.id === 'compass01' && target === 'grid01' && g) return void this.send({ type: 'placeCompass', onGrid: true, gx: g.gx, gy: g.gy }, 'clink');
    if (h.id === 'magnet01' && target === 'grid01' && g) return void this.send({ type: 'placeMagnet', onGrid: true, gx: g.gx, gy: g.gy, deg: h.deg }, 'clink');
    if (h.id === 'iron01') return void this.send({ type: 'moveIron', x: round(p.x, 0.5), y: round(p.y, 0.5) }, 'clink');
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
    const rot = h.deg * DEG;
    if (Math.hypot(nx - o.pose.x, ny - o.pose.y, h.curZ - o.pose.z) > 0.004 || Math.abs(rot - o.pose.rotationRad) > 1e-6) {
      this.dispatch({ type: 'setPose', id: h.id, pose: { x: nx, y: ny, z: h.curZ, rotationRad: rot }, support: 'hand' });
    }
    this.dockTarget = this.targetFor(h.id, { x: nx, y: ny, z: h.curZ });
    if (this.pointer && !h.keyboard) {
      const W = this.view.viewW();
      if (this.pointer.x < 30) this.view.edgePan(-1, dt);
      else if (this.pointer.x > W - 30) this.view.edgePan(1, dt);
    }
  }

  /** ¿Hay corriente en la bobina o una aguja oscilando? (el panel lo muestra). */
  busy(): boolean {
    return energizedF21(this.w);
  }
}
