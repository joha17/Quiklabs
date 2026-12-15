/**
 * Interacción de F23: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Carro: arrastrarlo a lo largo del carril lo lleva con la mano (la velocidad es la de la mano); al soltar el botón
 *   queda rodando con la velocidad que llevaba. Clic sobre el carro que rueda: la mano lo detiene. Clic en el clip:
 *   lo pone o lo quita.
 * - Imán: clic en el imán con la guarda puesta lo saca del carro a la mano; clic en el carro con el imán en la mano lo
 *   deja en la cuna (norte hacia +x; el panel permite invertirlo). Clic en el estuche: pone o quita la guarda.
 * - Bobinas: se toman del portabobinas arrastrándolas y se sueltan sobre un asiento (la normal queda hacia +x; el
 *   panel permite montarla invertida). Clic en un borne: engancha la punta roja (p) o la negra (n); clic de nuevo la
 *   suelta. Perilla del asiento: clic aprieta o afloja; con el tornillo flojo, arrastrar la placa corre la bobina.
 * - Registrador: botones de encendido, grabación, cero, rango, frecuencia de muestreo y la toma del codificador. Caja de
 *   carga: clic en la perilla cambia la resistencia; clic en la toma conecta la bobina del asiento central. Óhmetro:
 *   anular las puntas y medir la bobina que tenga cerca.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F23Host, F23Lens } from './host';
import type { F23Lab3D } from './F23Lab3D';
import type { F23Command, F23DispatchResult } from '../../simulation/f23-world/commands';
import type { CoilId, F23ObjKind, F23World, Pose, SeatId } from '../../simulation/f23-world/types';
import { CART_MIN, CART_MAX, GEOF23, coilAt } from '../../simulation/f23-world/geometry';
import { cartMovingF23, recordingF23 } from '../../simulation/f23-world/world';
import { homeOf, objRoom, COIL_IDS } from './layout';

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
  kind: F23ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'cart' | 'slide';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  /** Punto de agarre sobre el carril (cm de la sala) y valor inicial. */
  x0: number;
  v0: number;
}

const CLICK_PX = 6;
const G = GEOF23;
const round = (v: number, step: number) => Math.round(v / step) * step;
const isCoil = (id: string): id is CoilId => id === 'coilA' || id === 'coilB' || id === 'coilC';

export class F23Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F23 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Montajes del panel: la próxima bobina o el próximo imán se colocan invertidos. */
  flipNext = false;
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  /** Tiempo del mundo en que la mano suelta el carro que detuvo (o null). */
  private releaseAt: number | null = null;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F23Host, private lab: F23Lab3D) {}

  private get w(): F23World {
    return this.host.runtime.world;
  }

  private dispatch(c: F23Command): F23DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f23.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F23Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Lecturas y botones ───────────────

  private lastRun(): number | undefined {
    const w = this.w;
    return w.runOrder[w.runOrder.length - 1];
  }

  private lens(r: F23DispatchResult, target: F23Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readPeak(sign: 1 | -1, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readPeak', sign, run }), 'logger01');
  }

  readArea(lobe: 1 | 2, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readArea', lobe, run }), 'logger01');
  }

  readSpeed(at: 'coil' | 'in' | 'out', run = this.lastRun()) {
    return this.lens(this.send({ type: 'readSpeed', at, run }), 'logger01');
  }

  readEnergy(run = this.lastRun()) {
    return this.lens(this.send({ type: 'readEnergy', run }), 'logger01');
  }

  /** Óhmetro: mide la bobina indicada o, sin indicar, la que esté en el asiento central o la primera del portabobinas. */
  measure(coil?: CoilId) {
    const c = coil ?? coilAt(this.w, 'mid') ?? 'coilA';
    return this.lens(this.send({ type: 'measureResistance', coil: c }), 'ohm01');
  }

  cycleRate() {
    const rates = this.w.params.rates;
    const i = rates.indexOf(this.w.logger.rateHz);
    return this.send({ type: 'setRate', hz: rates[(i + 1) % rates.length] });
  }

  cycleRange() {
    return this.send({ type: 'setRange', idx: (this.w.logger.rangeIdx + 1) % this.w.params.volt.ranges.length });
  }

  cycleLoad() {
    const order = ['open', 10, 1, 0] as const;
    const i = order.indexOf(this.w.load.setting as (typeof order)[number]);
    return this.send({ type: 'setLoad', setting: order[(i + 1) % order.length] });
  }

  toggleRecording() {
    return this.send({ type: recordingF23(this.w) ? 'stopRecording' : 'startRecording' });
  }

  /** La mano detiene el carro donde está y lo suelta cuando ya está quieto (0,4 s del mundo después). */
  stopCart() {
    const w = this.w;
    if (!cartMovingF23(w)) return { ok: true };
    const r = this.send({ type: 'dragCart', xCm: round(w.cart.xCm, 0.01) }, null);
    if (r.ok) this.releaseAt = w.timeS + 0.4;
    return r;
  }

  /** Imán: con la guarda puesta lo saca del carro; en la mano, lo deja en la cuna. */
  magnet() {
    const w = this.w;
    if (w.magnet.on === 'cart') {
      if (w.cart.clip) this.send({ type: 'setClip', on: false }, 'clink');
      return this.send({ type: 'liftMagnet' }, 'clink');
    }
    const r = this.send({ type: 'placeMagnet', flipped: this.flipNext, dropCm: 0.5 }, 'metal');
    if (r.ok) this.flipNext = false;
    return r;
  }

  /** Borne de una bobina: engancha la punta que le corresponde (roja en p, negra en n) o la suelta si ya estaba. */
  terminal(coil: CoilId, term: 'p' | 'n') {
    const w = this.w;
    const probe = term === 'p' ? 'red' : 'black';
    const pr = w.probes[probe];
    if (pr.coil === coil && pr.term === term) return this.send({ type: 'connectProbe', probe, coil: null, term }, 'clink');
    return this.send({ type: 'connectProbe', probe, coil, term }, 'clink');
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
    if (this.hovered === 'load01') return this.cycleLoad(), true;
    if (this.hovered === 'logger01' && this.hoveredPart === 'range') {
      const n = this.w.params.volt.ranges.length;
      return this.send({ type: 'setRange', idx: (this.w.logger.rangeIdx + notch + n) % n }), true;
    }
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, tomas, bornes, perillas. */
  click(id: string, part?: string) {
    const w = this.w;
    if (isCoil(id)) {
      if (part === 'termP') return this.terminal(id, 'p');
      if (part === 'termN') return this.terminal(id, 'n');
      if (w.coils[id].at === 'rack') return this.measure(id);
    }
    switch (id) {
      case 'cart01':
        if (part === 'clip') return this.send({ type: 'setClip', on: !w.cart.clip }, 'clink');
        if (cartMovingF23(w)) return this.stopCart();
        if (w.magnet.on === 'hand') return this.magnet();
        break;
      case 'magnet01':
        if (w.magnet.on === 'cart' || w.magnet.on === 'hand') return this.magnet();
        break;
      case 'rack01':
        if (part === 'case') return this.send({ type: 'setKeeper', on: !w.magnet.keeper }, 'clink');
        break;
      case 'stand_mid':
      case 'stand_end': {
        const seat = id.slice(6) as SeatId;
        if (part === 'knob') return this.send({ type: 'setScrew', seat, on: !w.seats[seat].screwed }, 'metal');
        break;
      }
      case 'encoder01':
        return this.send({ type: 'connectEncoder', on: !w.encoder.connected }, 'clink');
      case 'logger01':
        if (part === 'power') return this.send({ type: 'loggerPower', on: !w.logger.on });
        if (part === 'rec') return this.toggleRecording();
        if (part === 'rate') return this.cycleRate();
        if (part === 'range') return this.cycleRange();
        if (part === 'zero') return this.send({ type: 'zeroVoltmeter' });
        if (part === 'enc') return this.send({ type: 'connectEncoder', on: !w.encoder.connected }, 'clink');
        if (part === 'dir') return this.send({ type: 'setEncoderDir', dir: w.encoder.dir === 1 ? -1 : 1 });
        return this.host.onLens?.('logger01');
      case 'load01':
        if (part === 'plug') return this.send({ type: 'connectLoad', coil: w.load.coil ? null : coilAt(w, 'mid') }, 'clink');
        return this.cycleLoad();
      case 'ohm01':
        if (part === 'null') return this.send({ type: 'nullOhmmeter' });
        return this.measure();
      case 'probes01': {
        const free = (['red', 'black'] as const).find((p) => w.probes[p].coil);
        if (free) return this.send({ type: 'connectProbe', probe: free, coil: null, term: free === 'red' ? 'p' : 'n' }, 'clink');
        const c = coilAt(w, 'mid');
        if (c) {
          this.terminal(c, 'p');
          return this.terminal(c, 'n');
        }
        break;
      }
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    const w = this.w;
    if (hit.id === 'cart01' && hit.part !== 'clip' && w.magnet.on !== 'hand') return 'cart';
    if (hit.id === 'magnet01' && w.magnet.on === 'cart' && !w.magnet.keeper) return 'cart';
    if (hit.id === 'stand_mid' && hit.part === 'plate' && !w.seats.mid.screwed && coilAt(w, 'mid')) return 'slide';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    const p = this.view?.toBench(k.sx, k.sy, G.axisZ);
    k.x0 = p?.x ?? 0;
    if (k.kind === 'cart') {
      this.releaseAt = null;
      k.v0 = w.cart.xCm;
      this.hintOnce('f23.hint.drag');
    }
    if (k.kind === 'slide') {
      const c = coilAt(w, 'mid');
      k.v0 = c ? w.coils[c].offsetCm : 0;
    }
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'cart': {
        const p = v.toBench(sx, sy, G.axisZ);
        const x = Math.max(CART_MIN - 2, Math.min(CART_MAX + 2, k.v0 + (p.x - k.x0)));
        this.run(this.dispatch({ type: 'dragCart', xCm: round(x, 0.01) }));
        break;
      }
      case 'slide': {
        const p = v.toBench(sx, sy, G.seats.mid.plate.h);
        this.run(this.dispatch({ type: 'slideCoil', cm: round(k.v0 + (p.x - k.x0), 0.1) }));
        break;
      }
    }
  }

  private endKnob(k: Knob) {
    if (k.kind === 'cart') this.dispatch({ type: 'releaseCart' });
  }

  /** Carro con el teclado: la mano lo lleva `dx` cm y lo suelta. */
  nudgeCart(dx: number) {
    const w = this.w;
    const x = Math.max(CART_MIN, Math.min(CART_MAX, (w.cart.held ? w.cart.targetCm : w.cart.xCm) + dx));
    return this.run(this.dispatch({ type: 'dragCart', xCm: round(x, 0.01) }));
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
      case 'r': return this.toggleRecording(), true;
      case 'z': return this.send({ type: 'zeroVoltmeter' }), true;
      case 's': return this.stopCart(), true;
      case 'o': return this.measure(), true;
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

  // ─────────────── Tomar y soltar (bobinas) ───────────────

  grabbable(id: string): boolean {
    if (!isCoil(id)) return false;
    const c = this.w.coils[id];
    return c.at === 'rack' || ((c.at === 'mid' || c.at === 'end') && !this.w.seats[c.at].screwed);
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    const w = this.w;
    const c = w.coils[id as CoilId];
    // La bobina montada sale de su asiento al tomarla.
    if ((c.at === 'mid' || c.at === 'end') && !this.run(this.dispatch({ type: 'unmountCoil', coil: id as CoilId })).ok) return false;
    const start = objRoom(this.w, id);
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: 0 }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    this.held = { id, kind: o.kind, z: Math.max(start.z, 6) + 10, curZ: start.z, x: start.x, y: start.y, keyboard, from };
    this.view?.setOrbitEnabled(false);
    this.host.onHeldChange?.(id);
    this.host.sound('click');
    this.hintOnce('f23.hint.mount');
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
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support: 'rack01' });
  }

  /** Asiento al que se acopla lo que se suelta en `p` (o null: vuelve al portabobinas). */
  targetFor(id: string, p: { x: number; y: number; z: number }): SeatId | null {
    if (!isCoil(id)) return null;
    for (const s of ['mid', 'end'] as SeatId[]) {
      const P = G.seats[s].plate;
      if (p.x > P.x0 - 6 && p.x < P.x1 + 6 && p.y > P.y0 - 8 && p.y < P.y1 + 8) return s;
    }
    return null;
  }

  /** Destino al soltar: asiento (montaje) o portabobinas. */
  place(h: HeldF, p: Pose) {
    const seat = this.targetFor(h.id, p);
    this.release(h);
    if (seat && isCoil(h.id)) {
      const r = this.send({ type: 'mountCoil', coil: h.id, seat, reversed: this.flipNext }, 'clink');
      if (r.ok) this.flipNext = false;
      return;
    }
    // Soltarla desde lo alto la golpea contra la mesada (el dominio decide si es un error).
    if (isCoil(h.id) && h.curZ > 12) this.dispatch({ type: 'dropCoil', coil: h.id, heightCm: Math.round(h.curZ) });
    this.host.sound('clink');
  }

  private restingIds(): string[] {
    return Object.keys(this.w.objects).filter((id) => id !== this.held?.id);
  }

  // ─────────────── Fotograma ───────────────

  frame(dt: number) {
    this.now += dt;
    if (this.releaseAt !== null && this.w.timeS >= this.releaseAt) {
      this.releaseAt = null;
      if (this.w.cart.held && this.knob?.kind !== 'cart') this.dispatch({ type: 'releaseCart' });
    }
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
    return cartMovingF23(w) || !!recordingF23(w);
  }

  coils() {
    return COIL_IDS;
  }
}
