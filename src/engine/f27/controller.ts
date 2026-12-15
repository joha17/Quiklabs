/**
 * Interacción de F27: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Módulos (resistores, bobina, capacitores y puentes): se toman de la bandeja, de un zócalo o del zócalo del LCR y se
 *   sueltan en el zócalo más cercano del protoboard (in, s1, s2, s3, p) o en el zócalo de prueba del LCR; soltados en
 *   otro lugar vuelven a la bandeja. La altura del ratón no decide errores de técnica (se informa una caída de 1 cm).
 * - Cable del generador: la ficha se lleva en la mano y se clava en el jack de una fila (canto frontal del tablero).
 * - Llave de descarga: clic la aprieta o la suelta.
 * - Generador: botones de encendido, forma de onda y salida (50 Ω / baja Z); perillas de frecuencia (arrastre
 *   logarítmico o rueda) y de amplitud; clic en la pantalla la lee.
 * - Osciloscopio: marcha/parada, disparo, inversión de CH2, llaves ×10 de las puntas y perillas de tiempo y tensión
 *   por división. Las puntas y la pinza de masa se sueltan sobre un borne de fila; lejos de los bornes vuelven al gancho.
 * - Medidor LCR: compensación en corto y lectura. Multímetro: el selector gira con clic, la pantalla lee; las puntas se
 *   apoyan sobre el zócalo `in`, el `s3` o la salida del generador.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F27Host, F27Lens } from './host';
import type { F27Lab3D } from './F27Lab3D';
import type { F27Command, F27DispatchResult } from '../../simulation/f27-world/commands';
import type { ClipAt, F27ObjKind, F27World, LeadsAt, MeterMode, Pose, RowId, SlotId, TipAt } from '../../simulation/f27-world/types';
import { ROWS } from '../../simulation/f27-world/types';
import { GEOF27, leadsSpot } from '../../simulation/f27-world/geometry';
import { recordingF27 } from '../../simulation/f27-world/world';
import { eyePoint, homeOf, objRoom, type EyeKeyF27 } from './layout';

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
  kind: F27ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'freq' | 'amp' | 'tdiv' | 'vdiv1' | 'vdiv2';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  v0: number;
}

const CLICK_PX = 6;
const G = GEOF27;
const MODULES: F27ObjKind[] = ['resistor', 'inductor', 'capacitor', 'jumper'];
const METER_ORDER: MeterMode[] = ['off', 'VAC', 'AAC'];
const TIP_OF: Record<string, 'ch1' | 'ch2'> = { ch1p: 'ch1', ch2p: 'ch2' };
const SLOTS: SlotId[] = ['in', 's1', 's2', 's3', 'p'];

export class F27Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F27 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Canal e instante que se leen con el cursor del osciloscopio (s desde el inicio del registro). */
  pick = { ch: 'ch1' as 'ch1' | 'ch2', tS: 0 };
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F27Host, private lab: F27Lab3D) {}

  private get w(): F27World {
    return this.host.runtime.world;
  }

  private dispatch(c: F27Command): F27DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f27.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F27Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  /** Ángulo (°) entre la vista y la normal de una pantalla (solo informativo: las pantallas digitales no tienen paralaje). */
  viewOf(target: EyeKeyF27) {
    const c = this.lab.camera?.position() ?? { x: 300, y: -200, z: 60 };
    const p = eyePoint(this.w, target);
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.asin(Math.max(-1, Math.min(1, v.x / len))) * 180) / Math.PI;
  }

  // ─────────────── Lecturas y botones ───────────────

  private lastRun(): number | undefined {
    const w = this.w;
    return w.runOrder[w.runOrder.length - 1];
  }

  private lens(r: F27DispatchResult, target: F27Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readMeter() {
    return this.lens(this.send({ type: 'readMeter' }), 'dmm01');
  }

  readLcr() {
    return this.lens(this.send({ type: 'readLcr' }), 'lcr01');
  }

  readGen() {
    return this.lens(this.send({ type: 'readGen' }), 'gen01');
  }

  measure(ch: 'ch1' | 'ch2', qty: 'vpp' | 'freq' | 'phase', run = this.lastRun()) {
    return this.lens(this.send({ type: 'measure', ch, qty, run }), 'scope01');
  }

  readCursor(ch = this.pick.ch, tS = this.pick.tS, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readCursor', ch, tS, run }), 'scope01');
  }

  toggleScope() {
    const w = this.w;
    return this.send({ type: recordingF27(w) || w.scope.armed ? 'stopScope' : 'armScope' });
  }

  cycleTrigger() {
    return this.send({ type: 'setTrigger', mode: this.w.scope.trigger === 'rise' ? 'off' : 'rise' });
  }

  cycleMeter() {
    const m = this.w.meter.mode;
    return this.send({ type: 'setMeterMode', mode: METER_ORDER[(METER_ORDER.indexOf(m) + 1) % METER_ORDER.length] });
  }

  /** Paso en una lista de escalas (perillas con muescas). */
  private stepList(list: number[], cur: number, n: number) {
    const i = list.findIndex((x) => Math.abs(x - cur) <= cur * 1e-6);
    return list[Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i) + n))];
  }

  tdivStep(n: number) {
    return this.run(this.dispatch({ type: 'setTdiv', s: this.stepList(this.w.params.scope.tdivs, this.w.scope.tdiv, n) }));
  }

  vdivStep(ch: 'ch1' | 'ch2', n: number) {
    return this.run(this.dispatch({ type: 'setVdiv', ch, v: this.stepList(this.w.params.scope.vdivs, this.w.scope[ch].vdiv, n) }));
  }

  /** Frecuencia del generador (4 cifras, como la pantalla). */
  freqTo(hz: number) {
    const p = this.w.params.gen;
    return this.run(this.dispatch({ type: 'setGenFreq', hz: Number(Math.max(p.freqMin, Math.min(p.freqMax, hz)).toPrecision(4)) }));
  }

  ampTo(vpp: number) {
    return this.run(this.dispatch({ type: 'setGenAmp', vpp: Math.max(0, Math.min(this.w.params.gen.vppMax, Math.round(vpp * 10) / 10)) }));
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
      this.knob = { kind, id: hit.id, sx, sy, moved: false, v0: 0 };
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
    if (h === 'gen01' && part === 'freq') return this.freqTo(w.gen.freq * (notch > 0 ? 1.02 : 1 / 1.02)), true;
    if (h === 'gen01' && part === 'amp') return this.ampTo(w.gen.vpp + notch * 0.1), true;
    if (h === 'scope01' && part === 'tdiv') return this.tdivStep(notch), true;
    if (h === 'scope01' && part === 'vdiv1') return this.vdivStep('ch1', notch), true;
    if (h === 'scope01' && part === 'vdiv2') return this.vdivStep('ch2', notch), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, llave, selector, pantallas. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'key01':
        return this.send({ type: 'dischargeKey', on: !w.key }, 'metal');
      case 'gen01':
        if (part === 'power') return this.send({ type: 'genPower', on: !w.gen.on });
        if (part === 'mode') return this.send({ type: 'setGenMode', mode: w.gen.mode === 'sine' ? 'square' : 'sine' });
        if (part === 'outz') return this.send({ type: 'setGenZ', z: w.gen.outZ === '50' ? 'low' : '50' });
        if (part === 'freq' || part === 'amp') return;
        return this.readGen();
      case 'scope01':
        if (part === 'run') return this.toggleScope();
        if (part === 'trig') return this.cycleTrigger();
        if (part === 'inv') return this.send({ type: 'setInvert', on: !w.scope.inv });
        if (part === 'x10a') return this.send({ type: 'setProbeX10', ch: 'ch1', on: !w.scope.ch1.x10 });
        if (part === 'x10b') return this.send({ type: 'setProbeX10', ch: 'ch2', on: !w.scope.ch2.x10 });
        if (part === 'tdiv') return this.tdivStep(1);
        if (part === 'vdiv1') return this.vdivStep('ch1', 1);
        if (part === 'vdiv2') return this.vdivStep('ch2', 1);
        return this.host.onLens?.('scope01');
      case 'lcr01':
        if (part === 'zero') return this.send({ type: 'zeroLcr' });
        if (part === 'read' || part === 'display' || w.lcr.part) return this.readLcr();
        return this.lab.camera?.eyeLevel('lcr01');
      case 'dmm01':
        if (part === 'dial') return this.cycleMeter();
        if (w.meter.mode !== 'off' && w.meter.leads !== 'none') return this.readMeter();
        return this.lab.camera?.eyeLevel('dmm01');
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    if (hit.id === 'gen01' && (hit.part === 'freq' || hit.part === 'amp')) return hit.part;
    if (hit.id === 'scope01' && (hit.part === 'tdiv' || hit.part === 'vdiv1' || hit.part === 'vdiv2')) return hit.part;
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    if (k.kind === 'freq') {
      k.v0 = w.gen.freq;
      this.hintOnce('f27.hint.freq');
    }
    if (k.kind === 'amp') k.v0 = w.gen.vpp;
  }

  private driveKnob(k: Knob, _sx: number, sy: number) {
    const dy = k.sy - sy;
    switch (k.kind) {
      case 'freq':
        // Arrastre logarítmico: ×1,01 cada 2 px (control fino cerca de la resonancia con la rueda).
        this.freqTo(k.v0 * Math.pow(1.005, dy));
        break;
      case 'amp':
        this.ampTo(k.v0 + dy * 0.02);
        break;
      default: {
        // Una muesca cada 24 px de arrastre vertical.
        const n = Math.trunc(dy / 24);
        if (n !== 0) {
          if (k.kind === 'tdiv') this.tdivStep(n);
          else this.vdivStep(k.kind === 'vdiv1' ? 'ch1' : 'ch2', n);
          k.sy = sy;
        }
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
      case 'a': return this.toggleScope(), true;
      case 'm': return this.readMeter(), true;
      case 'r': return this.readLcr(), true;
      case 'd': return this.send({ type: 'dischargeKey', on: !this.w.key }, 'metal'), true;
      case 'g': return this.readGen(), true;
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

  // ─────────────── Tomar y soltar (módulos, cable, puntas) ───────────────

  grabbable(id: string): boolean {
    const o = this.obj(id);
    if (!o) return false;
    return MODULES.includes(o.kind) || ['lead', 'leads', 'scopeProbe', 'groundClip'].includes(o.kind);
  }

  /** Saca del lugar lógico lo que se toma (el dominio puede negarse: capacitor cargado, generador encendido…). */
  private unseat(id: string): boolean {
    const w = this.w;
    const o = this.obj(id)!;
    if (MODULES.includes(o.kind)) {
      const seated = SLOTS.some((s) => w.slots[s] === id) || w.lcr.part === id;
      return !seated || this.run(this.dispatch({ type: 'placePart', id, slot: null })).ok;
    }
    if (id === 'leads01' && w.meter.leads !== 'none') return this.run(this.dispatch({ type: 'placeLeads', at: 'none' })).ok;
    if (id in TIP_OF && w.scope[TIP_OF[id]].tip !== 'none') return this.run(this.dispatch({ type: 'setTip', ch: TIP_OF[id], at: 'none' })).ok;
    if (id === 'gnd01' && w.scope.ground !== 'none') return this.run(this.dispatch({ type: 'setGround', at: 'none' })).ok;
    return true;
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    const start = objRoom(this.w, id);
    if (!this.unseat(id)) return false;
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: 0 }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    this.held = { id, kind: o.kind, z: Math.max(start.z, 4) + 8, curZ: start.z, x: start.x, y: start.y, keyboard, from };
    this.view?.setOrbitEnabled(false);
    this.host.onHeldChange?.(id);
    this.host.sound('click');
    if (o.kind === 'lead') this.hintOnce('f27.hint.lead');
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
    const support = h.kind === 'lead' ? 'board01' : 'bench';
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support });
  }

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve a su lugar). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    const w = this.w;
    const o = this.obj(id);
    if (!o) return null;
    if (MODULES.includes(o.kind)) {
      let best: string | null = null;
      let bd = 8;
      for (const s of SLOTS) {
        const [cx, cy] = G.slots[s];
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d < bd && (!w.slots[s] || w.slots[s] === id)) {
          bd = d;
          best = `slot:${s}`;
        }
      }
      const L = G.lcrSocket;
      const d = Math.hypot(p.x - (L.x0 + L.x1) / 2, p.y - (L.y0 + L.y1) / 2);
      if (d < bd && (!w.lcr.part || w.lcr.part === id)) best = 'slot:lcr';
      return best;
    }
    if (o.kind === 'lead') {
      if (p.y > G.board.y0 + 12 || p.x < G.board.x0 - 4 || p.x > G.board.x1 + 4) return null;
      const r = ROWS.find((x) => x !== 'GND' && Math.abs(p.x - G.rows[x]) < 7);
      return r ? `row:${r}` : null;
    }
    if (id === 'leads01') {
      let best: string | null = null;
      let bd = 6;
      for (const at of ['in', 's3', 'gen'] as LeadsAt[]) {
        const sp = leadsSpot(at)!;
        const d = Math.hypot(p.x - sp[0], p.y - sp[1]);
        if (d < bd) {
          bd = d;
          best = `leads:${at}`;
        }
      }
      return best;
    }
    if (o.kind === 'scopeProbe' || o.kind === 'groundClip') {
      const py = (G.postY[0] + G.postY[1]) / 2;
      if (Math.abs(p.y - py) > 5) return null;
      const rows = ROWS.filter((r) => o.kind === 'groundClip' || r !== 'GND');
      const n = rows.find((x) => Math.abs(p.x - G.rows[x]) < 5);
      return n ? `post:${n}` : null;
    }
    return null;
  }

  /** Destino al soltar. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (target?.startsWith('slot:')) {
      const slot = target.slice(5) as SlotId | 'lcr';
      return void this.send({ type: 'placePart', id: h.id, slot, dropCm: 1 }, 'clink');
    }
    if (h.kind === 'lead') {
      // Lejos de un jack, la ficha vuelve a la fila de donde salió.
      const row = (target?.startsWith('row:') ? target.slice(4) : this.w.lead) as RowId;
      if (row === this.w.lead) return void this.host.sound('clink');
      return void this.send({ type: 'setLead', row }, 'clink');
    }
    if (target?.startsWith('leads:')) return void this.send({ type: 'placeLeads', at: target.slice(6) as LeadsAt }, 'clink');
    if (target?.startsWith('post:')) {
      const at = target.slice(5);
      if (h.id === 'gnd01') return void this.send({ type: 'setGround', at: at as ClipAt }, 'clink');
      return void this.send({ type: 'setTip', ch: TIP_OF[h.id], at: at as TipAt }, 'clink');
    }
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

  /** ¿Hay un registro en curso o el osciloscopio armado? (el panel lo muestra). */
  busy(): boolean {
    const w = this.w;
    return !!recordingF27(w) || w.scope.armed;
  }
}
