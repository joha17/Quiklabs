/**
 * Interacción de F25: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Módulos (sonda de corriente, resistores, puente, bobinas, diodo): se toman de la bandeja o del zócalo y se sueltan
 *   en el zócalo más cercano del tablero; soltados en otro lugar vuelven a la bandeja. Con el diodo o la sonda de
 *   corriente en la mano, la tecla F los gira (sentido).
 * - Conmutador: clic en el contacto de carga o de descarga lleva la palanca allí; clic en la palanca, al centro
 *   (abierto).
 * - Fuente: botones de encendido y de modo; perillas de tensión y de frecuencia con arrastre vertical o rueda.
 * - Osciloscopio: encendido, marcha/parada, disparo, cero y calibración de la sonda de corriente; perillas de tiempo,
 *   V/div y A/div. La sonda diferencial se suelta delante de la bobina, del resistor o sobre el borne S (F la cruza);
 *   el cable de la sonda de corriente se enchufa en la ficha del sensor.
 * - Multímetro: el selector gira con clic; la pantalla lee; las puntas se sueltan detrás de la bobina, del resistor,
 *   sobre el puente del lazo (en serie) o sobre el borne de la fuente.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F25Host, F25Lens } from './host';
import type { F25Lab3D } from './F25Lab3D';
import type { F25Command, F25DispatchResult } from '../../simulation/f25-world/commands';
import type { DiffAt, F25ObjKind, F25World, MeterMode, Pose, ProbeAt, SlotId } from '../../simulation/f25-world/types';
import { GEOF25, SLOTS_F25, diffSpot, jackSpot, probeSpot, slotOf } from '../../simulation/f25-world/geometry';
import { recordingF25 } from '../../simulation/f25-world/world';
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
  kind: F25ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
  /** Diodo, sensor o sonda diferencial girados en la mano (sentido invertido al colocarlos). */
  reversed: boolean;
}

type KnobKind = 'volt' | 'freq' | 'tdiv' | 'vdiv' | 'adiv';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  /** Punto de agarre sobre el plano de trabajo (cm de la sala) y valor inicial. */
  x0: number;
  y0: number;
  v0: number;
}

const CLICK_PX = 6;
const G = GEOF25;
const round = (v: number, step: number) => Math.round(v / step) * step;
const MODULE_KINDS = ['resistor', 'jumper', 'inductor', 'diode', 'sensor'];
const METER_ORDER: MeterMode[] = ['off', 'V', 'A', 'ohm'];
const FLIPPABLE = new Set(['d01', 'cs01', 'ch1p']);

export class F25Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F25 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Canal, instante y nivel que se leen en la pantalla del osciloscopio (cursor en s, cruce en V o A). */
  pick = { ch: 'ch2' as 'ch1' | 'ch2', tS: 0.05, level: 1.26 };
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F25Host, private lab: F25Lab3D) {}

  private get w(): F25World {
    return this.host.runtime.world;
  }

  private dispatch(c: F25Command): F25DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f25.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F25Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Lecturas y botones ───────────────

  private lastRun(): number | undefined {
    const w = this.w;
    return w.runOrder[w.runOrder.length - 1];
  }

  private lens(r: F25DispatchResult, target: F25Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readMeter() {
    return this.lens(this.send({ type: 'readMeter' }), 'dmm01');
  }

  readCursor(ch = this.pick.ch, tS = this.pick.tS, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readCursor', ch, tS, run }), 'scope01');
  }

  readCrossing(ch = this.pick.ch, level = this.pick.level, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readCrossing', ch, level, run }), 'scope01');
  }

  toggleScope() {
    const w = this.w;
    return this.send({ type: recordingF25(w) || w.scope.armed ? 'stopScope' : 'armScope' });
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

  vdivStep(n: number) {
    return this.run(this.dispatch({ type: 'setVdiv', v: this.stepList(this.w.params.scope.vdivs, this.w.scope.ch1.vdiv, n) }));
  }

  adivStep(n: number) {
    return this.run(this.dispatch({ type: 'setAdiv', a: this.stepList(this.w.params.scope.adivs, this.w.scope.ch2.adiv, n) }));
  }

  voltTo(v: number) {
    return this.run(this.dispatch({ type: 'setSupplyV', v: Math.max(0, Math.min(this.w.params.supply.vMax, round(v, 0.1))) }));
  }

  freqTo(hz: number) {
    const p = this.w.params.supply;
    return this.run(this.dispatch({ type: 'setSupplyFreq', hz: Math.max(p.freqMin, Math.min(p.freqMax, round(hz, 0.1))) }));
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
      this.knob = { kind, id: hit.id, sx, sy, moved: false, x0: 0, y0: 0, v0: 0 };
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
    if (h === 'supply01' && part === 'freq') return this.freqTo(w.supply.freqHz * (notch > 0 ? 1.1 : 1 / 1.1)), true;
    if (h === 'scope01' && part === 'tdiv') return this.tdivStep(notch), true;
    if (h === 'scope01' && part === 'vdiv') return this.vdivStep(notch), true;
    if (h === 'scope01' && part === 'adiv') return this.adivStep(notch), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, contactos, selector. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'switch01':
        if (part === 'contactC') return this.send({ type: 'setSwitch', pos: 'charge' }, 'metal');
        if (part === 'contactD') return this.send({ type: 'setSwitch', pos: 'discharge' }, 'metal');
        if (part === 'lever') return this.send({ type: 'setSwitch', pos: 'open' }, 'metal');
        break;
      case 'supply01':
        if (part === 'power') return this.send({ type: 'supplyPower', on: !w.supply.on });
        if (part === 'mode') return this.send({ type: 'setSupplyMode', mode: w.supply.mode === 'dc' ? 'square' : 'dc' });
        if (part === 'display' || part === 'body') return this.lab.camera?.eyeLevel('supply01');
        break;
      case 'scope01':
        if (part === 'power') return this.send({ type: 'scopePower', on: !w.scope.on });
        if (part === 'run') return this.toggleScope();
        if (part === 'trig') return this.cycleTrigger();
        if (part === 'tdiv') return this.tdivStep(1);
        if (part === 'vdiv') return this.vdivStep(1);
        if (part === 'adiv') return this.adivStep(1);
        if (part === 'zero') return this.send({ type: 'zeroProbe' });
        if (part === 'cal') return this.send({ type: 'calibrateProbe' });
        return this.host.onLens?.('scope01');
      case 'dmm01':
        if (part === 'dial') return this.cycleMeter();
        if (part === 'fuse') return this.send({ type: 'replaceFuse' });
        if (w.meter.mode !== 'off' && w.meter.probes !== 'none') return this.readMeter();
        return this.lab.camera?.eyeLevel('dmm01');
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    if (hit.id === 'supply01' && hit.part === 'volt') return 'volt';
    if (hit.id === 'supply01' && hit.part === 'freq') return 'freq';
    if (hit.id === 'scope01' && (hit.part === 'tdiv' || hit.part === 'vdiv' || hit.part === 'adiv')) return hit.part;
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    if (k.kind === 'volt') k.v0 = w.supply.setV;
    if (k.kind === 'freq') k.v0 = w.supply.freqHz;
  }

  private driveKnob(k: Knob, _sx: number, sy: number) {
    const dy = k.sy - sy;
    switch (k.kind) {
      case 'volt':
        this.voltTo(k.v0 + dy * 0.05);
        break;
      case 'freq':
        this.freqTo(k.v0 * Math.pow(1.01, dy));
        break;
      default: {
        // Una muesca cada 24 px de arrastre vertical.
        const n = Math.trunc(dy / 24);
        if (n !== 0) {
          if (k.kind === 'tdiv') this.tdivStep(n);
          else if (k.kind === 'vdiv') this.vdivStep(n);
          else this.adivStep(n);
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
      if (k === 'f' && FLIPPABLE.has(h.id)) {
        h.reversed = !h.reversed;
        this.host.notify('info', h.reversed ? 'f25.hint.flippedRev' : 'f25.hint.flippedFwd');
        return true;
      }
      const d = { ArrowLeft: [-step / 2, 0], ArrowRight: [step / 2, 0], ArrowUp: [0, step / 2], ArrowDown: [0, -step / 2] }[key];
      if (d) {
        h.x += d[0];
        h.y += d[1];
        return true;
      }
      return false;
    }
    switch (k) {
      case 'c': return this.send({ type: 'setSwitch', pos: 'charge' }, 'metal'), true;
      case 'd': return this.send({ type: 'setSwitch', pos: 'discharge' }, 'metal'), true;
      case 'o': return this.send({ type: 'setSwitch', pos: 'open' }, 'metal'), true;
      case 'a': return this.toggleScope(), true;
      case 'm': return this.readMeter(), true;
      case 'l': return this.readCursor(), true;
      case 'x': return this.readCrossing(), true;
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

  // ─────────────── Tomar y soltar (módulos, puntas, sondas) ───────────────

  grabbable(id: string): boolean {
    const o = this.obj(id);
    if (!o) return false;
    return [...MODULE_KINDS, 'probes', 'diffProbe', 'currentLead'].includes(o.kind);
  }

  /** Saca del lugar lógico lo que se toma (el dominio puede negarse: fuente aplicada, bobina con corriente…). */
  private unseat(id: string): boolean {
    const w = this.w;
    const o = this.obj(id)!;
    if (MODULE_KINDS.includes(o.kind)) return !slotOf(w, id) || this.run(this.dispatch({ type: 'placePart', id, slot: null })).ok;
    if (id === 'probes01' && w.meter.probes !== 'none') return this.run(this.dispatch({ type: 'placeProbes', at: 'none' })).ok;
    if (id === 'ch1p' && w.scope.ch1.at !== 'none') return this.run(this.dispatch({ type: 'setDiff', at: 'none' })).ok;
    if (id === 'ch2c' && w.scope.ch2.plugged) return this.run(this.dispatch({ type: 'plugCurrent', on: false })).ok;
    return true;
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    const start = objRoom(this.w, id);
    const wasRev = (id === 'd01' && this.w.slots.d === id && this.w.diodeReversed) || (id === 'cs01' && this.w.slots.sense === id && this.w.senseReversed) || (id === 'ch1p' && this.w.scope.ch1.reversed);
    if (!this.unseat(id)) return false;
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: 0 }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    this.held = { id, kind: o.kind, z: Math.max(start.z, 6) + 8, curZ: start.z, x: start.x, y: start.y, keyboard, from, reversed: wasRev };
    this.view?.setOrbitEnabled(false);
    this.host.onHeldChange?.(id);
    this.host.sound('click');
    if (FLIPPABLE.has(id)) this.hintOnce('f25.hint.flip');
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
    const w = this.w;
    const o = this.obj(id);
    if (!o) return null;
    const nearest = <T extends string>(spots: Array<[T, number, number]>, r: number, tag: string) => {
      let best: string | null = null;
      let bd = r;
      for (const [k, x, y] of spots) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) {
          bd = d;
          best = `${tag}:${k}`;
        }
      }
      return best;
    };
    if (MODULE_KINDS.includes(o.kind)) {
      const free = SLOTS_F25.filter((s) => !w.slots[s] || w.slots[s] === id);
      return nearest(free.map((s) => [s, G.slots[s][0], G.slots[s][1]] as [SlotId, number, number]), 10, 'slot');
    }
    if (id === 'probes01') {
      const spots = (['L', 'R', 'series', 'source'] as ProbeAt[]).map((a) => [a, ...probeSpot(a)!] as [ProbeAt, number, number]);
      return nearest(spots, 5, 'probe');
    }
    if (id === 'ch1p') {
      const spots = (['L', 'R', 'S'] as DiffAt[]).map((a) => [a, ...diffSpot(a)!] as [DiffAt, number, number]);
      return nearest(spots, 5, 'diff');
    }
    if (id === 'ch2c') {
      const [jx, jy] = jackSpot();
      return Math.hypot(p.x - jx, p.y - jy) < 5 ? 'jack' : null;
    }
    return null;
  }

  /** Destino al soltar. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (target?.startsWith('slot:')) return void this.send({ type: 'placePart', id: h.id, slot: target.slice(5) as SlotId, reversed: h.reversed }, 'clink');
    if (target?.startsWith('probe:')) return void this.send({ type: 'placeProbes', at: target.slice(6) as ProbeAt }, 'clink');
    if (target?.startsWith('diff:')) return void this.send({ type: 'setDiff', at: target.slice(5) as DiffAt, reversed: h.reversed }, 'clink');
    if (target === 'jack') return void this.send({ type: 'plugCurrent', on: true }, 'clink');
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
    return !!recordingF25(w) || w.scope.armed;
  }
}
