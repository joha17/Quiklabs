/**
 * Interacción de F20: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Resistores, interruptor y bombillo: se toman de la bandeja (o de la placa) arrastrándolos y se sueltan sobre la
 *   placa: la pata «a» cae en el agujero bajo el puntero y la «b» a `span` columnas (o filas, con la pieza girada).
 *   R gira la pieza en la mano; la rueda o [ ] cambian la separación de las patas. Soltar fuera de la placa la
 *   devuelve a la bandeja.
 * - Puentes y puntas de los sensores: clic en la pieza y luego clic en el agujero de cada extremo (el cable sigue al
 *   puntero entre los dos clics). Clic en una pata ya colocada: la empuja hasta el fondo o la levanta.
 * - Puntas del multímetro y bornes de la fuente: clic en la punta (o el borne) y clic en un agujero o en la pata de una
 *   pieza; clic en una punta puesta la enfunda.
 * - Fuente: botón de salida, perillas de tensión y límite (arrastre vertical o rueda) y medidores de aguja (la lectura
 *   usa la dirección REAL de la cámara: paralaje). Multímetro: selector de modo, rango, REL, fusible y pantalla.
 *   Sensores: cero, frecuencia, calibración y pantalla. Pinza de la placa: clic.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F20Host, F20Lens } from './host';
import type { F20Lab3D } from './F20Lab3D';
import type { F20Command, F20DispatchResult } from '../../simulation/f20-world/commands';
import type { F20ObjKind, F20World, HoleId, MeterMode, Pose, SensorId } from '../../simulation/f20-world/types';
import { GEOF20, RIGID, holeAt, holeXY, parseHole } from '../../simulation/f20-world/geometry';
import { poweredF20 } from '../../simulation/f20-world/world';
import { eyePoint, homeOf, objRoom } from './layout';

export interface PickHitF {
  id: string;
  part?: string;
}

export interface ViewAdapterF {
  toBench(sx: number, sy: number, z: number): { x: number; y: number };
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
  kind: F20ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

/** Cable en la mano: punta del multímetro, borne de la fuente o extremo de un puente / sensor. */
export interface WiringF {
  kind: 'probe' | 'lead' | 'wire';
  id: string;
  /** Extremo «a» ya colocado (puentes y sensores). */
  first: HoleId | null;
  /** Punto del puntero sobre la placa (para dibujar el cable). */
  x: number;
  y: number;
}

type KnobKind = 'volt' | 'limit';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  v0: number;
}

const CLICK_PX = 6;
const SURFACES = new Set(['board01', 'tray01', 'sheet01']);
const G = GEOF20;
const MODES: MeterMode[] = ['OFF', 'V', 'A', 'OHM'];
const round = (v: number, step: number) => Math.round(v / step) * step;

export class F20Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  wiring: WiringF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  /** Agujero bajo el puntero (para resaltarlo). */
  hoverHole: HoleId | null = null;
  dockTarget: string | null = null;
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Pieza rígida en la mano: separación de las patas (columnas o filas) y orientación. */
  span = 4;
  vertical = false;
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F20Host, private lab: F20Lab3D) {}

  private get w(): F20World {
    return this.host.runtime.world;
  }

  private dispatch(c: F20Command): F20DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f20.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F20Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: (G.supply.x0 + G.supply.x1) / 2, y: -120, z: 40 };
  }

  /** Ángulo (°) entre la vista y la normal del cuadrante de la fuente, medido a lo largo de la escala (x). */
  viewOfSupply() {
    const p = eyePoint(this.w, 'supply01');
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.asin(Math.max(-1, Math.min(1, v.x / len))) * 180) / Math.PI;
  }

  // ─────────────── Lecturas y botones ───────────────

  private lens(r: F20DispatchResult, target: F20Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readMeter() {
    return this.lens(this.send({ type: 'readMeter' }), 'meter01');
  }

  readSensor(id: SensorId) {
    return this.lens(this.send({ type: 'readSensor', id }), id);
  }

  readSupply(what: 'V' | 'A') {
    const viewDeg = Math.round(this.viewOfSupply() * 10) / 10;
    return this.lens(this.send({ type: 'readSupply', what, viewDeg }), 'supply01');
  }

  cycleMode() {
    const m = this.w.meter.mode;
    return this.send({ type: 'meterMode', mode: MODES[(MODES.indexOf(m) + 1) % MODES.length] });
  }

  cycleRange() {
    const m = this.w.meter;
    const p = this.w.params.meter;
    const n = m.mode === 'V' ? p.vRanges.length : m.mode === 'A' ? p.aRanges.length : m.mode === 'OHM' ? p.ohmRanges.length : 0;
    if (!n) return this.run({ ok: false, code: 'METER_OFF' });
    return this.send({ type: 'meterRange', idx: (m.rangeIdx + 1) % n });
  }

  cycleRate(id: SensorId) {
    const rates = this.w.params.sensor.rates;
    const i = rates.indexOf(this.w.sensors[id].rateHz);
    return this.send({ type: 'sensorRate', id, hz: rates[(i + 1) % rates.length] });
  }

  voltTo(v: number) {
    return this.run(this.dispatch({ type: 'setVoltage', v: Math.max(0, Math.min(this.w.params.supply.vMax, round(v, 0.01))) }));
  }

  limitTo(a: number) {
    const s = this.w.params.supply;
    return this.run(this.dispatch({ type: 'setLimit', a: Math.max(s.limitMin, Math.min(s.limitMax, round(a, 0.01))) }));
  }

  // ─────────────── Puntero ───────────────

  /** Agujero de la placa bajo el puntero (o null). */
  holeUnder(sx: number, sy: number): HoleId | null {
    const p = this.view?.toBench(sx, sy, G.board.h);
    if (!p) return null;
    return holeAt(p.x, p.y, 0.2);
  }

  onPointerDown(sx: number, sy: number, button: number): boolean {
    if (button !== 0 || !this.view) return false;
    this.pointer = { x: sx, y: sy };
    if (this.blocked()) return true;
    if (this.wiring) {
      this.wireClick(sx, sy);
      return true;
    }
    const hit = this.view.pick(sx, sy, this.held?.id ?? null);
    if (this.held) {
      this.drop();
      return true;
    }
    if (!hit) {
      this.host.select(null);
      return false;
    }
    this.host.select(hit.id);
    const kind = this.knobFor(hit);
    if (kind) {
      this.knob = { kind, id: hit.id, sx, sy, moved: false, v0: kind === 'volt' ? this.w.supply.setV : this.w.supply.limitA };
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
      k.moved = true;
      if (k.kind === 'volt') this.voltTo(k.v0 + (k.sy - sy) * 0.02);
      else this.limitTo(k.v0 + (k.sy - sy) * 0.002);
      return;
    }
    const d = this.downAt;
    if (d && !this.held && Math.hypot(sx - d.x, sy - d.y) >= CLICK_PX) {
      this.downAt = null;
      this.grab(d.id);
      return;
    }
    this.hoverHole = this.holeUnder(sx, sy);
    if (this.wiring) {
      const p = this.view?.toBench(sx, sy, G.board.h);
      if (p) {
        const lim = clampToBench(p.x, p.y);
        this.wiring.x = lim.x;
        this.wiring.y = lim.y;
      }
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
    if (this.held && RIGID.has(this.w.parts[this.held.id]?.kind ?? 'jumper')) {
      this.span = Math.max(1, Math.min(6, this.span + notch));
      return true;
    }
    const h = this.hovered;
    const part = this.hoveredPart;
    if (h === 'supply01' && part === 'vKnob') return this.voltTo(this.w.supply.setV + notch * 0.1), true;
    if (h === 'supply01' && part === 'aKnob') return this.limitTo(this.w.supply.limitA + notch * 0.01), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, trabas, puntas, patas. */
  click(id: string, part?: string) {
    const w = this.w;
    const p = w.parts[id];
    if (p && (part === 'legA' || part === 'legB')) {
      const end = part === 'legA' ? 'a' : 'b';
      if (p[end].hole) return this.send({ type: 'seat', id, end, on: !p[end].seated }, 'click');
    }
    if (p && (p.kind === 'jumper' || p.kind === 'sensor') && part !== 'zero' && part !== 'rate' && part !== 'cal' && part !== 'display') return this.startWire('wire', id);
    if (p && p.kind === 'switch' && part === 'lever' && p.a.hole && p.b.hole) return this.send({ type: 'toggleSwitch', id });
    switch (id) {
      case 'board01':
        if (part === 'clamp') return this.send({ type: 'secureBoard', on: !w.board.secured }, 'metal');
        break;
      case 'supply01':
        if (part === 'power') return this.send({ type: 'supplyOutput', on: !w.supply.on });
        if (part === 'meterV') return this.readSupply('V');
        if (part === 'meterA') return this.readSupply('A');
        if (part === 'posLead' || part === 'negLead') {
          const which = part === 'posLead' ? 'pos' : 'neg';
          if (w.supply[which]) return this.send({ type: 'supplyLead', which, hole: null }, 'clink');
          return this.startWire('lead', which);
        }
        if (part === 'vKnob' || part === 'aKnob') return this.lab.camera?.eyeLevel('supply01');
        break;
      case 'meter01':
        if (part === 'dial') return this.cycleMode();
        if (part === 'range') return this.cycleRange();
        if (part === 'rel') return this.send({ type: 'meterRel' });
        if (part === 'fuse') return this.send({ type: 'replaceFuse' }, 'metal');
        if (part === 'display') return this.readMeter();
        if (part === 'red' || part === 'black') {
          if (w.meter[part]) return this.send({ type: 'probe', which: part, at: null }, 'clink');
          return this.startWire('probe', part);
        }
        return this.host.onLens?.('meter01');
      case 'cs1':
      case 'cs2':
        if (part === 'zero') return this.send({ type: 'zeroSensor', id });
        if (part === 'rate') return this.cycleRate(id);
        if (part === 'cal') return this.send({ type: 'calibrateSensor', id });
        if (part === 'display') return this.readSensor(id);
        return this.startWire('wire', id);
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    if (hit.id === 'supply01' && hit.part === 'vKnob') return 'volt';
    if (hit.id === 'supply01' && hit.part === 'aKnob') return 'limit';
    return null;
  }

  // ─────────────── Cables: puntas, bornes, puentes y sensores ───────────────

  startWire(kind: WiringF['kind'], id: string) {
    if (this.blocked()) return;
    const p = this.w.parts[id];
    // Un puente o un sensor que ya está en la placa se saca primero (se vuelve a cablear desde cero).
    if (kind === 'wire' && p && (p.a.hole || p.b.hole)) {
      const r = this.send({ type: 'place', id, a: null, b: null }, 'clink');
      if (!r.ok) return;
    }
    const at = objRoom(this.w, kind === 'wire' ? id : kind === 'probe' ? 'meter01' : 'supply01');
    this.wiring = { kind, id, first: null, x: at.x, y: at.y };
    this.view?.setOrbitEnabled(false);
    this.hintOnce(`f20.hint.wire_${kind}`);
  }

  cancelWire() {
    this.wiring = null;
    this.view?.setOrbitEnabled(true);
  }

  /** Clic con un cable en la mano: el agujero (o la pata de una pieza, para las puntas) bajo el puntero. */
  private wireClick(sx: number, sy: number) {
    const wr = this.wiring!;
    let hole = this.holeUnder(sx, sy);
    if (wr.kind === 'probe') {
      const hit = this.view?.pick(sx, sy, null);
      if (hit && this.w.parts[hit.id] && (hit.part === 'legA' || hit.part === 'legB')) {
        this.send({ type: 'probe', which: wr.id as 'red' | 'black', at: `${hit.id}:${hit.part === 'legA' ? 'a' : 'b'}` }, 'clink');
        return this.cancelWire();
      }
      if (!hole) return this.cancelWire();
      this.send({ type: 'probe', which: wr.id as 'red' | 'black', at: hole }, 'clink');
      return this.cancelWire();
    }
    if (wr.kind === 'lead') {
      if (hole) this.send({ type: 'supplyLead', which: wr.id as 'pos' | 'neg', hole }, 'clink');
      return this.cancelWire();
    }
    if (!hole) return this.cancelWire();
    if (!wr.first) {
      wr.first = hole;
      return;
    }
    hole = hole === wr.first ? null : hole;
    if (hole) this.send({ type: 'place', id: wr.id, a: wr.first, b: hole }, 'clink');
    this.cancelWire();
  }

  // ─────────────── Teclado ───────────────

  onKeyDown(key: string, shift: boolean): boolean {
    const k = key.toLowerCase();
    const h = this.held;
    if (this.wiring && key === 'Escape') return this.cancelWire(), true;
    if (h) {
      const step = shift ? 10 : 2;
      if (key === 'Enter') return this.drop(), true;
      if (key === 'Escape') return this.cancel(), true;
      if (k === 'r') return (this.vertical = !this.vertical), true;
      if (key === '[') return (this.span = Math.max(1, this.span - 1)), true;
      if (key === ']') return (this.span = Math.min(6, this.span + 1)), true;
      const d = { ArrowLeft: [-step / 2, 0], ArrowRight: [step / 2, 0], ArrowUp: [0, step / 2], ArrowDown: [0, -step / 2] }[key];
      if (d) {
        h.x += d[0];
        h.y += d[1];
        return true;
      }
      return false;
    }
    switch (k) {
      case 'm': return this.readMeter(), true;
      case 'p': return this.send({ type: 'supplyOutput', on: !this.w.supply.on }), true;
      case 'u': return this.readSupply('V'), true;
      case 'x': return this.cycleMode(), true;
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

  // ─────────────── Tomar y soltar piezas rígidas ───────────────

  grabbable(id: string): boolean {
    const p = this.w.parts[id];
    return !!p && RIGID.has(p.kind);
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    const p = this.w.parts[id];
    if (!o || this.blocked()) return false;
    if (p && (p.kind === 'jumper' || p.kind === 'sensor')) {
      this.startWire('wire', id);
      return true;
    }
    if (!this.grabbable(id)) return false;
    if (this.held) this.drop();
    // Lo que estaba en la placa sale de sus agujeros al tomarlo (y guarda su orientación).
    if (p && (p.a.hole || p.b.hole)) {
      const A = p.a.hole ? parseHole(p.a.hole) : null;
      const B = p.b.hole ? parseHole(p.b.hole) : null;
      if (A && B) {
        this.vertical = A.col === B.col;
        this.span = Math.max(1, this.vertical ? Math.abs(rowIndex(B.row) - rowIndex(A.row)) : Math.abs(B.col - A.col));
      }
      if (!this.dispatch({ type: 'place', id, a: null, b: null }).ok) return false;
    } else if (p) {
      this.vertical = false;
      this.span = p.kind === 'resistor' ? 4 : 3;
    }
    const start = objRoom(this.w, id);
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: 0 }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    this.held = { id, kind: o.kind, z: Math.max(start.z, 2) + 3, curZ: start.z, x: start.x, y: start.y, keyboard, from };
    this.view?.setOrbitEnabled(false);
    this.host.onHeldChange?.(id);
    this.host.sound('click');
    this.hintOnce('f20.hint.place');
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

  /** Devuelve la pieza a su ranura de la bandeja (el dominio guarda dónde está cada pata). */
  private release(h: HeldF) {
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support: 'tray' });
  }

  /** Agujeros de las dos patas si la pieza se suelta con la pata «a» en `p` (o null: fuera de la placa). */
  legsFor(p: { x: number; y: number }): [HoleId, HoleId] | null {
    const a = holeAt(p.x, p.y, 0.4);
    if (!a) return null;
    const q = parseHole(a)!;
    if (!this.vertical) {
      const col = q.col + this.span;
      if (col > G.cols) return null;
      return [a, `${q.row}${col}`];
    }
    const rows = ROWS_FRONT_TO_BACK;
    const i = rows.indexOf(q.row);
    const j = i - this.span;
    if (j < 0) return null;
    return [a, `${rows[j]}${q.col}`];
  }

  /** Destino al soltar: sobre la placa, en los agujeros bajo el puntero; si no, a la bandeja. */
  place(h: HeldF, p: Pose) {
    const legs = this.legsFor(p);
    this.release(h);
    if (legs) {
      const r = this.send({ type: 'place', id: h.id, a: legs[0], b: legs[1] }, 'clink');
      if (r.ok && poweredF20(this.w)) this.hintOnce('f20.hint.hot', 'warn');
      return;
    }
    this.host.sound('clink');
  }

  private restingIds(): string[] {
    // La placa, la bandeja y la lámina reciben piezas: no empujan lo que se lleva.
    return Object.keys(this.w.objects).filter((id) => id !== this.held?.id && !this.w.parts[id] && !SURFACES.has(id));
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
    const legs = this.legsFor({ x: nx, y: ny });
    this.dockTarget = legs ? `${legs[0]}–${legs[1]}` : null;
    if (this.pointer && !h.keyboard) {
      const W = this.view.viewW();
      if (this.pointer.x < 30) this.view.edgePan(-1, dt);
      else if (this.pointer.x > W - 30) this.view.edgePan(1, dt);
    }
  }

  /** ¿Hay energía en el banco? (el panel lo muestra). */
  busy(): boolean {
    return poweredF20(this.w);
  }

  /** Centro de un agujero (para la escena). */
  holePoint(h: HoleId) {
    const q = holeXY(h);
    return { x: q.x, y: q.y, z: G.board.h };
  }
}

/** Filas del frente hacia atrás (con la pieza girada, la pata «b» queda `span` filas más cerca del frente). */
const ROWS_FRONT_TO_BACK = ['n', 'p', 'j', 'i', 'h', 'g', 'f', 'e', 'd', 'c', 'b', 'a', 'P', 'N'];
const rowIndex = (r: string) => ROWS_FRONT_TO_BACK.indexOf(r);
