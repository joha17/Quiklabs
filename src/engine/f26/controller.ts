/**
 * Interacción de F26: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Módulos (capacitores y bobinas): se toman de la bandeja o del zócalo y se sueltan en un zócalo del tablero (el más
 *   cercano del tipo que corresponde); soltados en otro lugar vuelven a la bandeja. Con el electrolítico en la mano, la
 *   tecla F lo gira (polaridad); la tecla X lo suelta en el aire desde la altura a la que se lleva.
 * - Tablero: clic en una presilla abre o cierra las dos; clic en un tornillo los afloja o los aprieta.
 * - Conmutación: clic en la palanca S1 o S2 la cierra o la abre; clic en la barrera de descarga la aprieta o la suelta.
 * - Fuente: botón de encendido; perilla de tensión con arrastre vertical o rueda.
 * - Osciloscopio: botones de encendido, marcha/parada y disparo; perillas de tiempo, de tensión por división y de nivel
 *   de disparo. La punta del CH1 y su pinza de masa se llevan en la mano y se sueltan sobre un borne (S, C, K, AUX,
 *   GND); la pinza de corriente se cierra sobre un bucle de cable (rama de la fuente o de la bobina). Clic en la flecha
 *   de la pinza la invierte; clic en su botón ZERO la pone en cero.
 * - Multímetro LCR: el selector gira con clic, REL anula las puntas, la pantalla lee; las puntas se sueltan sobre el
 *   capacitor, la bobina o el borne de la fuente, y un clic sobre ellas en su apoyo las pone en corto.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F26Host, F26Lens } from './host';
import type { F26Lab3D } from './F26Lab3D';
import type { F26Command, F26DispatchResult } from '../../simulation/f26-world/commands';
import type { ClampAt, F26ObjKind, F26World, MeterMode, NodeId, Pose, ProbeAt, SlotId, TipAt } from '../../simulation/f26-world/types';
import { GEOF26, probeSpot } from '../../simulation/f26-world/geometry';
import { recordingF26 } from '../../simulation/f26-world/world';
import { homeOf, objRoom } from './layout';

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
  kind: F26ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
  /** Electrolítico girado en la mano (polaridad invertida al enchufarlo). */
  reversed: boolean;
}

type KnobKind = 'volt' | 'tdiv' | 'vdiv1' | 'vdiv2' | 'level';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  v0: number;
}

const CLICK_PX = 6;
const G = GEOF26;
const round = (v: number, step: number) => Math.round(v / step) * step;
const SLOT_OF_KIND: Record<string, SlotId[]> = { capacitor: ['c', 'cp'], inductor: ['l'] };
const METER_ORDER: MeterMode[] = ['off', 'V', 'ohm', 'C', 'L'];
const GRABBABLE: F26ObjKind[] = ['capacitor', 'inductor', 'probes', 'scopeProbe', 'groundClip', 'clamp'];

export class F26Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F26 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Lo que se lee en la pantalla del osciloscopio: canal, cursor (s), lóbulo del pico y ciclos del período. */
  pick = { ch: 'ch1' as 'ch1' | 'ch2', tS: 0.02, n: 1, cycles: 3 };
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F26Host, private lab: F26Lab3D) {}

  private get w(): F26World {
    return this.host.runtime.world;
  }

  private dispatch(c: F26Command): F26DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f26.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F26Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Lecturas y botones ───────────────

  private lastRun(): number | undefined {
    const w = this.w;
    return w.runOrder[w.runOrder.length - 1];
  }

  private lens(r: F26DispatchResult, target: F26Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readMeter() {
    return this.lens(this.send({ type: 'readMeter' }), 'dmm01');
  }

  readCursor(ch = this.pick.ch, tS = this.pick.tS, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readCursor', ch, tS, run }), 'scope01');
  }

  readPeriod(ch = this.pick.ch, cycles = this.pick.cycles, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readPeriod', ch, cycles, run }), 'scope01');
  }

  readPeak(ch = this.pick.ch, n = this.pick.n, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readPeak', ch, n, run }), 'scope01');
  }

  toggleScope() {
    const w = this.w;
    return this.send({ type: recordingF26(w) || w.scope.armed ? 'stopScope' : 'armScope' });
  }

  cycleTrigger() {
    const order = ['off', 'rise', 'fall'] as const;
    return this.send({ type: 'setTrigger', mode: order[(order.indexOf(this.w.scope.trigger) + 1) % order.length] });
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
    const P = this.w.params.scope;
    const cur = ch === 'ch1' ? this.w.scope.ch1.vdiv : this.w.scope.ch2.vdiv;
    return this.run(this.dispatch({ type: 'setVdiv', ch, v: this.stepList(ch === 'ch1' ? P.vdivs : P.vdivs2, cur, n) }));
  }

  voltTo(v: number) {
    return this.run(this.dispatch({ type: 'setSupplyV', v: Math.max(0, Math.min(this.w.params.supply.vMax, round(v, 0.1))) }));
  }

  /** Nivel de disparo del CH1 (pasos de 0,1 V). */
  levelTo(v: number) {
    const lim = 4 * this.w.scope.ch1.vdiv;
    return this.run(this.dispatch({ type: 'setTrigLevel', v: Math.max(-lim, Math.min(lim, round(v, 0.1))) }));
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
    if (h === 'supply01' && part === 'volt') return this.voltTo(w.supply.setV + notch * 0.1), true;
    if (h === 'scope01' && part === 'tdiv') return this.tdivStep(notch), true;
    if (h === 'scope01' && part === 'vdiv1') return this.vdivStep('ch1', notch), true;
    if (h === 'scope01' && part === 'vdiv2') return this.vdivStep('ch2', notch), true;
    if (h === 'scope01' && part === 'level') return this.levelTo(w.scope.trigLevel + notch * 0.1), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: palancas, barrera, presillas, tornillos, botones, selector, pinza. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'switch01':
        if (part === 'lever1') return this.send({ type: 'setS1', on: !w.sw.s1 }, 'metal');
        if (part === 'lever2') return this.send({ type: 'setS2', on: !w.sw.s2 }, 'metal');
        if (part === 'key') return this.send({ type: 'dischargeKey', on: !w.sw.key });
        break;
      case 'board01':
        if (part === 'clipL' || part === 'clipR' || part === 'clipPostL' || part === 'clipPostR') return this.send({ type: 'setClips', on: !w.clips }, 'metal');
        if (part === 'screw1' || part === 'screw2') return this.send({ type: 'setScrews', on: !w.screws }, 'metal');
        break;
      case 'supply01':
        if (part === 'power') return this.send({ type: 'supplyPower', on: !w.supply.on });
        if (part === 'display' || part === 'body') return this.lab.camera?.eyeLevel('supply01');
        break;
      case 'scope01':
        if (part === 'power') return this.send({ type: 'scopePower', on: !w.scope.on });
        if (part === 'run') return this.toggleScope();
        if (part === 'trig') return this.cycleTrigger();
        if (part === 'tdiv') return this.tdivStep(1);
        if (part === 'vdiv1') return this.vdivStep('ch1', 1);
        if (part === 'vdiv2') return this.vdivStep('ch2', 1);
        if (part === 'level') return this.levelTo(w.scope.trigLevel + 0.5);
        return this.host.onLens?.('scope01');
      case 'dmm01':
        if (part === 'dial') return this.cycleMeter();
        if (part === 'rel') return this.send({ type: 'nullMeter' });
        if (w.meter.mode !== 'off' && w.meter.probes !== 'none') return this.readMeter();
        return this.lab.camera?.eyeLevel('dmm01');
      case 'clamp01':
        if (part === 'zero') return this.send({ type: 'zeroClamp' });
        if (part === 'arrow') return this.send({ type: 'flipClamp' });
        break;
      case 'probes01':
        if (w.meter.probes === 'none') return this.send({ type: 'placeProbes', at: 'short' }, 'clink');
        if (w.meter.probes === 'short') return this.send({ type: 'placeProbes', at: 'none' }, 'clink');
        break;
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    if (hit.id === 'supply01' && hit.part === 'volt') return 'volt';
    if (hit.id === 'scope01' && (hit.part === 'tdiv' || hit.part === 'vdiv1' || hit.part === 'vdiv2' || hit.part === 'level')) return hit.part;
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    if (k.kind === 'volt') k.v0 = w.supply.setV;
    if (k.kind === 'level') k.v0 = w.scope.trigLevel;
  }

  private driveKnob(k: Knob, _sx: number, sy: number) {
    const dy = k.sy - sy;
    switch (k.kind) {
      case 'volt':
        this.voltTo(k.v0 + dy * 0.05);
        break;
      case 'level':
        this.levelTo(k.v0 + dy * 0.02);
        break;
      case 'tdiv':
      case 'vdiv1':
      case 'vdiv2': {
        // Una muesca cada 24 px de arrastre vertical.
        const n = Math.trunc(dy / 24);
        if (n !== 0) {
          if (k.kind === 'tdiv') this.tdivStep(n);
          else this.vdivStep(k.kind === 'vdiv1' ? 'ch1' : 'ch2', n);
          k.sy = sy;
        }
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
      if (k === 'f' && h.kind === 'capacitor') {
        h.reversed = !h.reversed;
        this.host.notify('info', h.reversed ? 'f26.hint.flippedRev' : 'f26.hint.flippedFwd');
        return true;
      }
      if (k === 'x' && (h.kind === 'capacitor' || h.kind === 'inductor')) return this.letGo(), true;
      const d = { ArrowLeft: [-step / 2, 0], ArrowRight: [step / 2, 0], ArrowUp: [0, step / 2], ArrowDown: [0, -step / 2] }[key];
      if (d) {
        h.x += d[0];
        h.y += d[1];
        return true;
      }
      if (k === 'pageup' || k === 'pagedown') {
        h.z = Math.max(2, Math.min(40, h.z + (k === 'pageup' ? 2 : -2)));
        return true;
      }
      return false;
    }
    switch (k) {
      case '1': return this.send({ type: 'setS1', on: !this.w.sw.s1 }, 'metal'), true;
      case '2': return this.send({ type: 'setS2', on: !this.w.sw.s2 }, 'metal'), true;
      case 'd': return this.send({ type: 'dischargeKey', on: !this.w.sw.key }), true;
      case 'a': return this.toggleScope(), true;
      case 'm': return this.readMeter(), true;
      case 't': return this.readPeriod(), true;
      case 'p': return this.readPeak(), true;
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

  // ─────────────── Tomar y soltar (módulos, puntas, pinzas) ───────────────

  grabbable(id: string): boolean {
    const o = this.obj(id);
    return !!o && GRABBABLE.includes(o.kind);
  }

  /** Saca del lugar lógico lo que se toma (el dominio puede negarse: capacitor cargado, presillas, tornillos…). */
  private unseat(id: string): boolean {
    const w = this.w;
    const o = this.obj(id)!;
    if (o.kind === 'capacitor' || o.kind === 'inductor') {
      const inSlot = (['c', 'cp', 'l'] as SlotId[]).some((s) => w.slots[s] === id);
      return !inSlot || this.run(this.dispatch({ type: 'placePart', id, slot: null })).ok;
    }
    if (id === 'probes01' && w.meter.probes !== 'none') return this.run(this.dispatch({ type: 'placeProbes', at: 'none' })).ok;
    if (id === 'ch1p' && w.scope.ch1.tip !== 'none') return this.run(this.dispatch({ type: 'setTip', at: 'none' })).ok;
    if (id === 'gnd01' && w.scope.ground !== 'none') return this.run(this.dispatch({ type: 'setGround', at: 'none' })).ok;
    if (id === 'clamp01' && w.clamp.at !== 'none') return this.run(this.dispatch({ type: 'placeClamp', at: 'none' })).ok;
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
    this.held = { id, kind: o.kind, z: Math.max(start.z, 6) + 8, curZ: start.z, x: start.x, y: start.y, keyboard, from, reversed: false };
    this.view?.setOrbitEnabled(false);
    this.host.onHeldChange?.(id);
    this.host.sound('click');
    if (o.kind === 'capacitor' && this.w.caps[id]?.polarized) this.hintOnce('f26.hint.flip');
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

  /** Soltar en el aire (tecla X): la pieza cae a la mesada desde la altura a la que se lleva (E13; muy alto, E17). */
  letGo() {
    const h = this.held;
    if (!h) return;
    this.held = null;
    this.view?.setOrbitEnabled(true);
    this.host.onHeldChange?.(null);
    const heightCm = Math.max(0, Math.round(h.curZ * 10) / 10);
    this.release(h);
    this.send({ type: 'dropPart', id: h.id, heightCm }, 'clink');
  }

  /** Devuelve la pieza a su lugar lógico (el dominio guarda dónde está cada cosa). */
  private release(h: HeldF) {
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support: 'bench' });
  }

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve a su lugar). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    const w = this.w;
    const o = this.obj(id);
    if (!o) return null;
    const slots = SLOT_OF_KIND[o.kind];
    if (slots) {
      let best: string | null = null;
      let bd = 9;
      for (const s of slots) {
        const [cx, cy] = G.slots[s];
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d < bd && (!w.slots[s] || w.slots[s] === id)) {
          bd = d;
          best = `slot:${s}`;
        }
      }
      return best;
    }
    if (id === 'probes01') {
      let best: string | null = null;
      let bd = 5;
      for (const at of ['C', 'L', 'S'] as ProbeAt[]) {
        const sp = probeSpot(at);
        if (!sp) continue;
        const d = Math.hypot(p.x - sp[0], p.y - sp[1]);
        if (d < bd) {
          bd = d;
          best = `probe:${at}`;
        }
      }
      return best;
    }
    if (o.kind === 'scopeProbe' || o.kind === 'groundClip') {
      const py = (G.postY[0] + G.postY[1]) / 2;
      if (Math.abs(p.y - py) > 5) return null;
      const nodes = (Object.keys(G.posts) as NodeId[]).filter((n) => (o.kind === 'groundClip' ? n === 'GND' : n !== 'GND'));
      const n = nodes.find((x) => Math.abs(p.x - G.posts[x]) < 4);
      return n ? `post:${n}` : null;
    }
    if (o.kind === 'clamp') {
      for (const k of ['S', 'L'] as const) {
        const [x, y] = G.loops[k];
        if (Math.hypot(p.x - x, p.y - y) < 5) return `loop:${k}`;
      }
      const [cx, cy] = G.slots.c;
      if (w.slots.c && Math.hypot(p.x - cx, p.y - cy) < 5) return 'loop:cap';
    }
    return null;
  }

  /** Destino al soltar. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (target?.startsWith('slot:')) return void this.send({ type: 'placePart', id: h.id, slot: target.slice(5) as SlotId, reversed: h.reversed }, 'clink');
    if (target?.startsWith('probe:')) return void this.send({ type: 'placeProbes', at: target.slice(6) as ProbeAt }, 'clink');
    if (target?.startsWith('post:')) {
      const at = target.slice(5);
      if (h.id === 'gnd01') return void this.send({ type: 'setGround', at: 'GND' }, 'clink');
      return void this.send({ type: 'setTip', at: at as TipAt }, 'clink');
    }
    if (target?.startsWith('loop:')) return void this.send({ type: 'placeClamp', at: target.slice(5) as ClampAt | 'cap' }, 'clink');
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
    return !!recordingF26(w) || w.scope.armed;
  }
}
