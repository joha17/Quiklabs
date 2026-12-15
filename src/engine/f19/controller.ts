/**
 * Interacción de F19: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Puntas y puentes: se arrastran desde su lugar de reposo o desde el agujero donde están; al soltar sobre un agujero
 *   de la protoboard, un borne o una pinza de prueba de la bandeja, se enchufan allí; soltadas lejos, vuelven a reposo.
 * - Componentes: se arrastran de la bandeja a la protoboard; al soltar, cada pata entra en el agujero bajo ella (las
 *   patas quedan a 6 cm, cuatro columnas). Soltados fuera de la protoboard vuelven a su pinza.
 * - Fuente: perillas de tensión y de límite con arrastre vertical o rueda; botón de salida, pata delantera y agujas
 *   (clic: leer; la lectura usa la dirección REAL de la cámara, con paralaje si se mira de costado).
 * - Multímetros: selector con arrastre horizontal, rueda o clic (siguiente posición); REL, CAL, velocidad y fusible;
 *   clic en la pantalla: leer. Termopar: botón de encendido, pinza que se arrastra al cuerpo o a una pata.
 * - Protoboard: clic en las trabas, trabar o destrabar.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no sale de la mesada ni atraviesa los aparatos.
 */
import { clampToBench } from '../interaction/viewport';
import type { F19Host, F19Lens } from './host';
import type { F19Lab3D } from './F19Lab3D';
import type { F19Command, F19DispatchResult } from '../../simulation/f19-world/commands';
import { COMP_IDS, DIAL, TIP_IDS, type CompId, type DialPos, type F19ObjKind, type F19World, type MeterId, type Pose, type TipId } from '../../simulation/f19-world/types';
import { GEOF19, holeX, legsOf, parseHole, pointXY, POSTS, traySocket } from '../../simulation/f19-world/geometry';
import { busyF19 } from '../../simulation/f19-world/world';
import { eyePoint, homeOf, type EyeKeyF19 } from './layout';

export interface PickHitF {
  id: string;
  part?: string;
}

export interface ViewAdapterF {
  toBench(sx: number, sy: number, z: number): { x: number; y: number };
  toWall?(sx: number, sy: number, y: number): { x: number; z: number };
  solidPush?(id: string, cur: { x: number; y: number; z?: number }, x: number, y: number, resting: readonly string[], grounded: boolean, point?: boolean): { x: number; y: number };
  solidFloor?(id: string, cur: { x: number; y: number; z: number }, x: number, y: number, resting: readonly string[]): number;
  pick(sx: number, sy: number, excludeId?: string | null): PickHitF | null;
  viewW(): number;
  setOrbitEnabled(on: boolean): void;
  edgePan(dir: -1 | 1, dt: number): void;
}

export interface HeldF {
  id: string;
  kind: F19ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

/** Lo que se lleva con el puntero: una punta, un componente o la pinza del termopar. */
export interface CarryF {
  kind: 'tip' | 'comp' | 'clip';
  id: string;
  x: number;
  y: number;
  /** Destino si se suelta ahora (agujero, borne, pinza, componente) o null (vuelve a reposo). */
  target: string | null;
}

type KnobKind = 'knobV' | 'knobI' | 'dial' | 'carry';
interface Knob {
  kind: KnobKind;
  id: string;
  part?: string;
  sx: number;
  sy: number;
  moved: boolean;
  v0: number;
}

const CLICK_PX = 6;
const G = GEOF19;
const round = (v: number, step: number) => Math.round(v / step) * step;
const METER_OF: Record<string, MeterId> = { mm1: 'm1', mm2: 'm2' };
/** Altura (cm) a la que se lleva lo que se arrastra: pasa sobre los aparatos bajos. */
const CARRY_Z = 26;
const ROWS = Object.keys(G.board.rows);

export class F19Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F19 no deja fantasmas de objetos. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Punta, componente o pinza que se está llevando (la escena la dibuja en el puntero). */
  carry: CarryF | null = null;
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F19Host, private lab: F19Lab3D) {}

  private get w(): F19World {
    return this.host.runtime.world;
  }

  private dispatch(c: F19Command): F19DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f19.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F19Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: 216, y: -200, z: 60 };
  }

  /** Paralaje (°, con signo) entre la vista y la normal de la escala, a lo largo del eje en que la escala crece. */
  private parallax(p: { x: number; y: number; z: number }, axis: { x: number; y: number; z: number }) {
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.asin(Math.max(-1, Math.min(1, (v.x * axis.x + v.y * axis.y + v.z * axis.z) / len))) * 180) / Math.PI;
  }

  /** Aguja de la fuente: la escala crece a lo largo de x; mirar de costado corre la lectura. */
  viewOf(target: EyeKeyF19) {
    return this.parallax(eyePoint(this.w, target), { x: 1, y: 0, z: 0 });
  }

  // ─────────────── Lecturas y botones ───────────────

  private lens(r: F19DispatchResult, target: F19Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readMeter(m: MeterId) {
    return this.lens(this.send({ type: 'readMeter', meter: m }), m === 'm1' ? 'mm1' : 'mm2');
  }

  readSupply(what: 'V' | 'I') {
    const viewDeg = Math.round(this.viewOf(what === 'V' ? 'needleV' : 'needleA') * 10) / 10;
    return this.lens(this.send({ type: 'readSupply', what, viewDeg }), 'ps01');
  }

  readTemperature() {
    return this.lens(this.send({ type: 'readTemperature' }), 'thermo01');
  }

  voltageTo(v: number) {
    return this.run(this.dispatch({ type: 'setVoltage', v: Math.max(0, Math.min(this.w.params.supply.vMax, round(v, 0.01))) }));
  }

  limitTo(a: number) {
    const P = this.w.params.supply;
    return this.run(this.dispatch({ type: 'setCurrentLimit', a: Math.max(P.iLimMin, Math.min(P.iLimMax, round(a, 0.01))) }));
  }

  /** Selector del multímetro: `step` posiciones (con signo). */
  dialStep(m: MeterId, step: number) {
    const i = DIAL.indexOf(this.w.meters[m].dial);
    const next = DIAL[(i + step + DIAL.length * 4) % DIAL.length] as DialPos;
    return this.send({ type: 'setDial', meter: m, pos: next });
  }

  output(on = !this.w.supply.out) {
    return this.send({ type: 'supplyOutput', on });
  }

  // ─────────────── Enchufar (lo usan el gesto, el teclado y la demostración) ───────────────

  plug(tip: TipId, at: string | null) {
    return this.send({ type: 'plug', tip, at }, at ? 'clink' : 'click');
  }

  insert(comp: CompId, a: string, b: string) {
    return this.send({ type: 'insert', comp, a, b }, 'clink');
  }

  remove(comp: CompId) {
    return this.send({ type: 'remove', comp }, 'click');
  }

  clip(comp: CompId | null, spot: 'body' | 'leg' = 'body') {
    return this.send({ type: 'clipThermo', comp, spot }, 'clink');
  }

  /** Punto de enchufe más cercano a (x, y): agujero (≤ 0,9 cm), borne o pinza de prueba (≤ 2 cm). */
  nearestPlug(x: number, y: number): string | null {
    let best: string | null = null;
    let bd = Infinity;
    const B = G.board;
    if (x > B.x0 - 1 && x < B.x1 + 1 && y > B.y0 - 1 && y < B.y1 + 1) {
      const col = Math.round((x - B.cx0) / B.pitch) + 1;
      for (const r of ROWS) {
        if (col < 1 || col > B.cols) continue;
        const d = Math.hypot(x - holeX(col), y - B.rows[r]);
        if (d < bd && d < 0.9) {
          bd = d;
          best = `${r}${col}`;
        }
      }
    }
    const others = [...POSTS, ...COMP_IDS.flatMap((c) => [traySocket(c, 'a'), traySocket(c, 'b')])];
    for (const at of others) {
      const p = pointXY(at)!;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < bd && d < 2) {
        bd = d;
        best = at;
      }
    }
    return best;
  }

  /** Agujeros de las patas si el componente se suelta con su centro en (x, y): horizontal, cuatro columnas. */
  legsAt(x: number, y: number): { a: string; b: string } | null {
    const B = G.board;
    if (x < B.x0 || x > B.x1 || y < B.y0 || y > B.y1) return null;
    const half = 2;
    const colA = Math.round((x - B.cx0) / B.pitch) + 1 - half;
    const colB = colA + 2 * half;
    if (colA < 1 || colB > B.cols) return null;
    let row: string | null = null;
    let bd = Infinity;
    for (const r of ROWS) {
      const d = Math.abs(y - B.rows[r]);
      if (d < bd) {
        bd = d;
        row = r;
      }
    }
    return row && bd < 1 ? { a: `${row}${colA}`, b: `${row}${colB}` } : null;
  }

  /** Componente (y lugar) bajo la pinza del termopar si se suelta en (x, y). */
  clipAt(x: number, y: number): { comp: CompId; spot: 'body' | 'leg' } | null {
    for (const c of COMP_IDS) {
      if (c === 'lamp') continue;
      const l = legsOf(this.w, c);
      const mx = (l.a.x + l.b.x) / 2;
      const my = (l.a.y + l.b.y) / 2;
      if (Math.hypot(x - mx, y - my) < 1.6) return { comp: c, spot: 'body' };
      if (Math.min(Math.hypot(x - l.a.x, y - l.a.y), Math.hypot(x - l.b.x, y - l.b.y)) < 1.4) return { comp: c, spot: 'leg' };
    }
    return null;
  }

  private carryTarget(c: CarryF): string | null {
    if (c.kind === 'tip') return this.nearestPlug(c.x, c.y);
    if (c.kind === 'comp') {
      const l = this.legsAt(c.x, c.y);
      return l ? `${l.a}–${l.b}` : null;
    }
    const k = this.clipAt(c.x, c.y);
    return k ? `${k.comp}:${k.spot}` : null;
  }

  private endCarry(c: CarryF) {
    this.carry = null;
    if (c.kind === 'tip') return void this.plug(c.id as TipId, this.nearestPlug(c.x, c.y));
    if (c.kind === 'comp') {
      const comp = c.id as CompId;
      const l = this.legsAt(c.x, c.y);
      if (l) return void this.insert(comp, l.a, l.b);
      if (this.w.comps[comp].at) return void this.remove(comp);
      return;
    }
    const k = this.clipAt(c.x, c.y);
    this.clip(k?.comp ?? null, k?.spot ?? 'body');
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
    const kind = this.knobFor(hit);
    if (kind) {
      this.knob = { kind, id: hit.id, part: hit.part, sx, sy, moved: false, v0: 0 };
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
    if (this.view) {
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
      else if (k.kind === 'carry' && this.carry) this.endCarry(this.carry);
      this.downAt = null;
      return;
    }
    const d = this.downAt;
    this.downAt = null;
    if (d) this.click(d.id, d.part);
  }

  onWheel(dy: number): boolean {
    const notch = dy > 0 ? -1 : 1;
    const w = this.w;
    const h = this.hovered;
    const part = this.hoveredPart;
    if (h === 'ps01' && part === 'knobV') return this.voltageTo(w.supply.vSet + notch * 0.1), true;
    if (h === 'ps01' && part === 'knobI') return this.limitTo(w.supply.iLim + notch * 0.01), true;
    if (h && METER_OF[h] && part === 'dial') return this.dialStep(METER_OF[h], notch), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, selector, trabas, agujas, pantallas. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'board01':
        if (part === 'lockL' || part === 'lockR') return this.send({ type: 'secureBoard', on: !w.board.secured }, 'metal');
        break;
      case 'ps01':
        if (part === 'out') return this.output();
        if (part === 'foot') return this.send({ type: 'tiltSupply', on: !w.supply.tilted }, 'metal');
        if (part === 'needleV') return this.readSupply('V');
        if (part === 'needleA') return this.readSupply('I');
        if (part === 'knobV' || part === 'knobI') return this.host.onLens?.('ps01');
        break;
      case 'mm1':
      case 'mm2': {
        const m = METER_OF[id];
        if (part === 'dial') return this.dialStep(m, 1);
        if (part === 'rel') return this.send({ type: 'meterRel', meter: m });
        if (part === 'cal') return this.send({ type: 'calibrateMeter', meter: m });
        if (part === 'rate') return this.send({ type: 'setMeterRate', meter: m, rate: w.meters[m].rate === 'fast' ? 'slow' : 'fast' });
        if (part === 'fuse') return this.send({ type: 'replaceFuse', meter: m }, 'clink');
        if (part === 'lcd' || part === 'body') return this.readMeter(m);
        break;
      }
      case 'thermo01':
        if (part === 'power') return this.send({ type: 'thermoPower', on: !w.thermo.on });
        if (part === 'lcd' || part === 'body') return this.readTemperature();
        break;
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    if (hit.id === 'ps01' && hit.part === 'knobV') return 'knobV';
    if (hit.id === 'ps01' && hit.part === 'knobI') return 'knobI';
    if (METER_OF[hit.id] && hit.part === 'dial') return 'dial';
    if (hit.part?.startsWith('tip:')) return 'carry';
    if ((COMP_IDS as string[]).includes(hit.id)) return 'carry';
    if (hit.id === 'thermo01' && hit.part === 'clip') return 'carry';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    if (k.kind === 'knobV') k.v0 = w.supply.vSet;
    if (k.kind === 'knobI') k.v0 = w.supply.iLim;
    if (k.kind === 'dial') k.v0 = DIAL.indexOf(w.meters[METER_OF[k.id]].dial);
    if (k.kind === 'carry') {
      const p = this.view?.toBench(k.sx, k.sy, G.board.h) ?? { x: 0, y: 0 };
      const kind: CarryF['kind'] = k.part?.startsWith('tip:') ? 'tip' : k.id === 'thermo01' ? 'clip' : 'comp';
      const id = kind === 'tip' ? k.part!.slice(4) : k.id;
      this.carry = { kind, id, x: p.x, y: p.y, target: null };
      this.hintOnce(`f19.hint.${kind}`);
    }
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'knobV':
        this.voltageTo(k.v0 + (k.sy - sy) * 0.02);
        break;
      case 'knobI':
        this.limitTo(k.v0 + (k.sy - sy) * 0.004);
        break;
      case 'dial': {
        const m = METER_OF[k.id];
        const target = Math.max(0, Math.min(DIAL.length - 1, Math.round(k.v0 + (sx - k.sx) / 25)));
        if (DIAL[target] !== this.w.meters[m].dial) this.send({ type: 'setDial', meter: m, pos: DIAL[target] as DialPos });
        break;
      }
      case 'carry':
        break;
    }
  }

  onKeyDown(key: string, shift: boolean): boolean {
    const k = key.toLowerCase();
    switch (k) {
      case 'o': return this.output(), true;
      case 'v': return this.readMeter('m1'), true;
      case 'i': return this.readMeter('m2'), true;
      case 't': return this.readTemperature(), true;
      case '+': return this.voltageTo(this.w.supply.vSet + (shift ? 1 : 0.1)), true;
      case '-': return this.voltageTo(this.w.supply.vSet - (shift ? 1 : 0.1)), true;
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
    return false;
  }

  onKeyUp(): boolean {
    return false;
  }

  // ─────────────── Compatibilidad: F19 no toma objetos enteros en la mano ───────────────

  grabbable(_id: string): boolean {
    return false;
  }

  grab(_id: string, _keyboard = false): boolean {
    return false;
  }

  drop() {
    this.held = null;
  }

  cancel() {
    this.held = null;
    this.carry = null;
  }

  private restingIds(): string[] {
    return Object.keys(this.w.objects);
  }

  // ─────────────── Fotograma ───────────────

  frame(dt: number) {
    this.now += dt;
    const c = this.carry;
    this.dockTarget = null;
    if (!c || !this.view || !this.pointer) return;
    // Lo que se lleva sigue al puntero sobre la mesada, a la altura de transporte (pasa sobre lo bajo, choca con lo alto).
    const p = this.view.toBench(this.pointer.x, this.pointer.y, c.kind === 'comp' ? G.board.h + 1 : G.board.h);
    const lim = clampToBench(p.x, p.y);
    const pushed = this.view.solidPush?.(`carry:${c.id}`, { x: c.x, y: c.y, z: CARRY_Z }, lim.x, lim.y, this.restingIds(), false, true) ?? lim;
    c.x = pushed.x;
    c.y = pushed.y;
    c.target = this.carryTarget(c);
    this.dockTarget = c.target;
    const W = this.view.viewW();
    if (this.pointer.x < 30) this.view.edgePan(-1, dt);
    else if (this.pointer.x > W - 30) this.view.edgePan(1, dt);
  }

  /** ¿Hay algo energizado o caliente? (el panel lo muestra). */
  busy(): boolean {
    return busyF19(this.w);
  }

  /** Lugar de reposo de un objeto (compatibilidad con la vista común). */
  home(id: string) {
    return homeOf(id);
  }

  /** Puntas enchufadas en este momento (para el panel). */
  plugged(): Array<{ tip: TipId; at: string }> {
    return TIP_IDS.filter((t) => this.w.tips[t]).map((t) => ({ tip: t, at: this.w.tips[t]! }));
  }

  /** ¿Es `at` un agujero de la protoboard? */
  isHole(at: string) {
    return !!parseHole(at);
  }
}
