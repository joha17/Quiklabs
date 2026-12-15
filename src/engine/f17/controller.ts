/**
 * Interacción de F17: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Generador: la perilla fija la carga (arrastre vertical o rueda); la pantalla se amplía con un clic.
 * - Varilla de carga y varilla de tierra: se toman y se sueltan sobre un conductor (esferas A y B, fuentes, carga de
 *   prueba): la primera le deja la carga de la consigna, la segunda la descarga.
 * - Banco: el carro se arrastra a lo largo del riel (el índice sobre la regla se lee con la dirección REAL de la cámara:
 *   paralaje); el cuerpo del sensor se gira con arrastre horizontal; la traba, la toma, el cero, la calibración, el rango
 *   y la tasa son botones; la pantalla lee la fuerza. La pantalla a tierra y la pesa patrón se ponen o quitan con clic;
 *   el calibre mide el hueco entre las esferas.
 * - Tablero: las fuentes, la carga de prueba y el lápiz del electrómetro se arrastran sobre la grilla; clic en una
 *   fuente la pone o la quita del tablero. Interfaz de la sonda y electrómetro: botones.
 * - Papel: los electrodos se arrastran; clic en su pinza cambia el cable (suelto → «+» → «−»). La punta se arrastra
 *   levantada y un clic la apoya o la levanta. Fuente: encendido y perilla de tensión. Multímetro: modo, COM, cero y
 *   lectura.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F17Host, F17Lens } from './host';
import type { F17Lab3D } from './F17Lab3D';
import type { F17Command, F17DispatchResult } from '../../simulation/f17-world/commands';
import type { ChargeId, ElectrodeId, F17ObjKind, F17World, Pose, SourceId, Terminal } from '../../simulation/f17-world/types';
import { GEOF17, sourceRoom } from '../../simulation/f17-world/geometry';
import { energizedF17 } from '../../simulation/f17-world/world';
import { eyePoint, homeOf, objRoom, type EyeKeyF17 } from './layout';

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
  kind: F17ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'charge' | 'carriage' | 'tilt' | 'source' | 'probe' | 'vprobe' | 'electrode' | 'tip' | 'volt';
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
  u0: number;
}

const CLICK_PX = 6;
const G = GEOF17;
const round = (v: number, step: number) => Math.round(v / step) * step;
/** Conductores que reciben la varilla de carga o la de tierra. */
const CONDUCTOR_OF: Record<string, ChargeId> = { sphereA: 'A', sphereB: 'B', c1: 'c1', c2: 'c2', c3: 'c3', probe01: 'probe' };
/** Ciclo del cable de un electrodo: suelto → «+» → «−» → suelto. */
const NEXT_LEAD: Record<string, Terminal | null> = { null: '+', '+': '-', '-': null };
const NEXT_COM: Record<string, ElectrodeId | null> = { null: 'elecL', elecL: 'elecR', elecR: null };

export class F17Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F17 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F17Host, private lab: F17Lab3D) {}

  private get w(): F17World {
    return this.host.runtime.world;
  }

  private dispatch(c: F17Command): F17DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f17.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F17Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: G.xA0 + 20, y: -200, z: 60 };
  }

  /** Paralaje (°, con signo) entre la vista y la normal de la escala, medido a lo largo del eje en que la escala crece. */
  private parallax(p: { x: number; y: number; z: number }, axis: { x: number; y: number; z: number }) {
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.asin(Math.max(-1, Math.min(1, (v.x * axis.x + v.y * axis.y + v.z * axis.z) / len))) * 180) / Math.PI;
  }

  /** Regla: la escala crece a lo largo de x; mirar de costado corre la lectura. */
  viewOf(target: EyeKeyF17) {
    return this.parallax(eyePoint(this.w, target), { x: 1, y: 0, z: 0 });
  }

  // ─────────────── Lecturas y botones ───────────────

  private lens(r: F17DispatchResult, target: F17Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readForce() {
    return this.lens(this.send({ type: 'readForce' }), 'force01');
  }

  /** Regla: posición del carro con la vista real (paralaje). */
  readRuler() {
    const viewDeg = Math.round(this.viewOf('ruler') * 10) / 10;
    return this.lens(this.send({ type: 'readRuler', viewDeg }), 'ruler');
  }

  readGap() {
    return this.send({ type: 'readGap' });
  }

  readProbe(axis: 'x' | 'y') {
    return this.lens(this.send({ type: 'readProbe', axis }), 'probemeter01');
  }

  readPotential() {
    return this.lens(this.send({ type: 'readPotential' }), 'electrometer01');
  }

  readSupply() {
    return this.lens(this.send({ type: 'readSupply' }), 'source01');
  }

  readVoltage() {
    return this.lens(this.send({ type: 'readVoltage' }), 'meter01');
  }

  chargeTo(nc: number) {
    return this.run(this.dispatch({ type: 'setCharge', nc: Math.max(-this.w.params.gen.maxNc, Math.min(this.w.params.gen.maxNc, round(nc, 0.1))) }));
  }

  voltTo(v: number) {
    return this.run(this.dispatch({ type: 'setVoltage', v: Math.max(0, Math.min(this.w.params.supply.maxV, round(v, 0.01))) }));
  }

  cycleForceRange() {
    return this.send({ type: 'setForceRange', idx: (this.w.force.rangeIdx + 1) % this.w.params.force.ranges.length });
  }

  cycleForceRate() {
    const rates = this.w.params.force.rates;
    return this.send({ type: 'setForceRate', hz: rates[(rates.indexOf(this.w.force.rateHz) + 1) % rates.length] });
  }

  cycleLead(id: ElectrodeId) {
    return this.send({ type: 'connectLead', id, to: NEXT_LEAD[String(this.w.supply.wires[id])] }, 'clink');
  }

  cycleCom() {
    return this.send({ type: 'connectCom', to: NEXT_COM[String(this.w.meter.com)] }, 'clink');
  }

  /** Fuente del tablero: fuera, la pone en su clavija; puesta, la devuelve al soporte. */
  toggleSource(id: SourceId) {
    return this.send({ type: 'placeSource', id, on: !this.w.board.sources[id].on }, 'clink');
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
      this.knob = { kind, id: hit.id, sx, sy, moved: false, x0: 0, y0: 0, v0: 0, u0: 0 };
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
    if (h === 'gen01' && part === 'knob') return this.chargeTo(w.gen.setNc + notch * 0.5), true;
    if (h === 'source01' && part === 'knob') return this.voltTo(w.supply.setV + notch * 0.1), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, trabas, tomas, pantallas. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'gen01':
        return this.host.onLens?.('gen01');
      case 'force01':
        if (part === 'lock') return this.send({ type: 'secureSensor', on: !w.force.secured }, 'metal');
        if (part === 'plug') return this.send({ type: 'connectForce', on: !w.force.connected }, 'clink');
        if (part === 'zero') return this.send({ type: 'zeroForce' });
        if (part === 'cal') return this.send({ type: 'calibrateForce' });
        if (part === 'range') return this.cycleForceRange();
        if (part === 'rate') return this.cycleForceRate();
        if (part === 'display') return this.readForce();
        break;
      case 'sphereB':
      case 'ruler01':
        if (id === 'ruler01' || part === 'index') return this.readRuler();
        break;
      case 'caliper01':
        return this.readGap();
      case 'shield01':
        return this.send({ type: 'placeShield', on: !w.coulomb.shieldIn }, 'clink');
      case 'calmass01':
        return this.send({ type: 'placeCalMass', on: !w.coulomb.calIn }, 'clink');
      case 'c1':
      case 'c2':
      case 'c3':
        return this.toggleSource(id);
      case 'probemeter01':
        if (part === 'plug') return this.send({ type: 'connectProbe', on: !w.probeSensor.connected }, 'clink');
        if (part === 'zero') return this.send({ type: 'zeroProbe' });
        if (part === 'readX') return this.readProbe('x');
        if (part === 'readY') return this.readProbe('y');
        return this.host.onLens?.('probemeter01');
      case 'electrometer01':
        if (part === 'ground') return this.send({ type: 'groundElectrometer', on: !w.electrometer.grounded }, 'clink');
        if (part === 'read') return this.readPotential();
        return this.host.onLens?.('electrometer01');
      case 'elecL':
      case 'elecR':
        return this.cycleLead(id);
      case 'tip01':
        return this.send({ type: 'pressTip', on: !w.tip.pressed }, null);
      case 'source01':
        if (part === 'power') return this.send({ type: 'supplyPower', on: !w.supply.on });
        if (part === 'display') return this.readSupply();
        break;
      case 'meter01':
        if (part === 'mode') return this.send({ type: 'setMeterMode', mode: w.meter.mode === 'V' ? 'A' : 'V' });
        if (part === 'com') return this.cycleCom();
        if (part === 'zero') return this.send({ type: 'zeroMeter' });
        if (part === 'display') return this.readVoltage();
        break;
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    const w = this.w;
    if (hit.id === 'gen01' && hit.part === 'knob') return 'charge';
    if (hit.id === 'sphereB' && hit.part !== 'index') return 'carriage';
    if (hit.id === 'force01' && (hit.part === 'body' || hit.part === 'rod')) return 'tilt';
    if ((hit.id === 'c1' || hit.id === 'c2' || hit.id === 'c3') && w.board.sources[hit.id].on) return 'source';
    if (hit.id === 'probe01') return 'probe';
    if (hit.id === 'vprobe01') return 'vprobe';
    if ((hit.id === 'elecL' || hit.id === 'elecR') && hit.part !== 'clip') return 'electrode';
    if (hit.id === 'tip01') return 'tip';
    if (hit.id === 'source01' && hit.part === 'knob') return 'volt';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    const z = k.kind === 'carriage' ? G.base.h : k.kind === 'electrode' || k.kind === 'tip' ? G.paperBoard.h : G.board.h;
    const p = this.view?.toBench(k.sx, k.sy, z);
    k.x0 = p?.x ?? 0;
    k.y0 = p?.y ?? 0;
    switch (k.kind) {
      case 'charge':
        k.v0 = w.gen.setNc;
        break;
      case 'volt':
        k.v0 = w.supply.setV;
        break;
      case 'carriage':
        k.v0 = w.coulomb.railCm;
        this.hintOnce('f17.hint.carriage');
        break;
      case 'tilt':
        k.v0 = w.force.tiltDeg;
        break;
      case 'source': {
        const s = w.board.sources[k.id as SourceId];
        k.v0 = s.gx;
        k.u0 = s.gy;
        break;
      }
      case 'probe':
        k.v0 = w.board.probe.gx;
        k.u0 = w.board.probe.gy;
        break;
      case 'vprobe':
        k.v0 = w.board.vprobe.gx;
        k.u0 = w.board.vprobe.gy;
        break;
      case 'electrode': {
        const e = w.paper.elec[k.id as ElectrodeId];
        k.v0 = e.px;
        k.u0 = e.py;
        if (w.supply.on) this.hintOnce('f17.hint.liveBoundary', 'warn');
        break;
      }
      case 'tip':
        k.v0 = w.tip.px;
        k.u0 = w.tip.py;
        if (w.tip.pressed) this.dispatch({ type: 'pressTip', on: false });
        break;
    }
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    const at = (z: number) => {
      const p = v.toBench(sx, sy, z);
      return { dx: p.x - k.x0, dy: p.y - k.y0 };
    };
    switch (k.kind) {
      case 'charge':
        this.chargeTo(k.v0 + (k.sy - sy) * 0.1);
        break;
      case 'volt':
        this.voltTo(k.v0 + (k.sy - sy) * 0.02);
        break;
      case 'carriage': {
        const d = at(G.base.h);
        this.run(this.dispatch({ type: 'moveCarriage', rCm: round(k.v0 + d.dx, 0.1) }));
        break;
      }
      case 'tilt':
        this.run(this.dispatch({ type: 'tiltForce', deg: k.v0 + (sx - k.sx) * 0.08 }));
        break;
      case 'source': {
        const d = at(G.board.h);
        this.run(this.dispatch({ type: 'moveSource', id: k.id as SourceId, gx: round(k.v0 + d.dx, 0.5), gy: round(k.u0 + d.dy, 0.5) }));
        break;
      }
      case 'probe': {
        const d = at(G.board.h);
        this.run(this.dispatch({ type: 'moveProbe', gx: round(k.v0 + d.dx, 0.5), gy: round(k.u0 + d.dy, 0.5) }));
        break;
      }
      case 'vprobe': {
        const d = at(G.board.h);
        this.run(this.dispatch({ type: 'moveVProbe', gx: round(k.v0 + d.dx, 0.5), gy: round(k.u0 + d.dy, 0.5) }));
        break;
      }
      case 'electrode': {
        const d = at(G.paperBoard.h);
        this.run(this.dispatch({ type: 'moveElectrode', id: k.id as ElectrodeId, px: round(k.v0 + d.dx, 0.5), py: round(k.u0 + d.dy, 0.5) }));
        break;
      }
      case 'tip': {
        const d = at(G.paperBoard.h);
        this.run(this.dispatch({ type: 'moveTip', px: round(k.v0 + d.dx, 0.5), py: round(k.u0 + d.dy, 0.5) }));
        break;
      }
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
      case 'f': return this.readForce(), true;
      case 'r': return this.readRuler(), true;
      case 'x': return this.readProbe('x'), true;
      case 'y': return this.readProbe('y'), true;
      case 'v': return this.readVoltage(), true;
      case 'p': return this.send({ type: 'pressTip', on: !this.w.tip.pressed }, null), true;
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

  // ─────────────── Tomar y soltar (varilla de carga y varilla de tierra) ───────────────

  grabbable(id: string): boolean {
    return id === 'wand01' || id === 'ground01';
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    const start = objRoom(this.w, id);
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: 0 }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    this.held = { id, kind: o.kind, z: 26, curZ: start.z, x: start.x, y: start.y, keyboard, from };
    this.view?.setOrbitEnabled(false);
    this.host.onHeldChange?.(id);
    this.host.sound('click');
    this.hintOnce(id === 'wand01' ? 'f17.hint.wand' : 'f17.hint.ground');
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

  /** Devuelve la varilla a su soporte (el dominio guarda dónde está cada cosa). */
  private release(h: HeldF) {
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support: 'bench' });
  }

  /** Conductor que toca la varilla soltada en `p` (el más cercano a menos de 5 cm en planta), o null. */
  targetFor(_id: string, p: { x: number; y: number; z: number }): string | null {
    let best: string | null = null;
    let bd = 5;
    for (const c of Object.keys(CONDUCTOR_OF)) {
      const q = this.conductorAt(c);
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  private conductorAt(id: string) {
    const w = this.w;
    if (id === 'c1' || id === 'c2' || id === 'c3') return sourceRoom(w, id);
    return objRoom(w, id);
  }

  /** Destino al soltar: la varilla toca el conductor y vuelve a su soporte. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (!target) return void this.host.sound('clink');
    const t = CONDUCTOR_OF[target];
    if (h.id === 'wand01') return void this.send({ type: 'chargeSphere', target: t }, 'clink');
    return void this.send({ type: 'groundSphere', target: t }, 'clink');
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

  /** ¿Hay energía en el puesto? (el panel lo muestra). */
  busy(): boolean {
    return energizedF17(this.w);
  }
}
