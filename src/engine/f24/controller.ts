/**
 * Interacción de F24: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Manivela: clic en la empuñadura la toma o la suelta; arrastre vertical (o rueda) sobre ella fija la rapidez con
 *   que la mano la gira (rev/s; hacia abajo, al revés). La mano sigue girando a esa rapidez hasta cambiarla.
 * - Cárter: clic en el pestillo traba o destraba; clic en la tapa o una pared lo abre o lo cierra. Pasador: clic lo
 *   pone o lo saca. Freno: arrastre vertical o rueda sobre la perilla. Escobillas: clic en la palanca las baja o sube.
 * - Imanes: clic en un imán cambia el entrehierro (angosto/ancho); clic en el yugo invierte su polaridad.
 * - Cartuchos: se arrastran del soporte al rotor (con el cárter abierto); clic en uno del soporte también lo monta.
 * - Bornera: clic en el bloque cablea la carga; clic en un borne conecta o quita las puntas del voltímetro.
 * - Pinza de corriente: clic la cierra o la abre. Caja de carga: selector (clic, arrastre o rueda), interruptor,
 *   prensas. Multímetro, tacómetro y analizador: botón de encendido y lectura sobre la pantalla. Torquímetro: clic pone
 *   el cero con el eje quieto o lee el par de la última captura.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F24Host, F24Lens } from './host';
import type { F24Lab3D } from './F24Lab3D';
import type { F24Command, F24DispatchResult } from '../../simulation/f24-world/commands';
import type { F24ObjKind, F24World, Pose, TurnsN } from '../../simulation/f24-world/types';
import { GEOF24 } from '../../simulation/f24-world/geometry';
import { recordingF24, spinningF24, stoppedF24 } from '../../simulation/f24-world/world';
import { objRoom, restRoom } from './layout';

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
  kind: F24ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'crank' | 'brake' | 'load';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  v0: number;
}

export type RunReadF24 = 'readPeak' | 'readFreq' | 'readCurrent' | 'readTorque' | 'readPowerIn' | 'readPowerOut';

const CLICK_PX = 6;
const G = GEOF24;
const round = (v: number, step: number) => Math.round(v / step) * step;
const CART: Record<string, TurnsN> = { cart50: 50, cart100: 100, cart200: 200 };

export class F24Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F24 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F24Host, private lab: F24Lab3D) {}

  private get w(): F24World {
    return this.host.runtime.world;
  }

  private dispatch(c: F24Command): F24DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f24.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F24Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Lecturas y botones ───────────────

  private lastRun(): number | undefined {
    const w = this.w;
    return w.runOrder[w.runOrder.length - 1];
  }

  private lens(r: F24DispatchResult, target: F24Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readVoltmeter() {
    return this.lens(this.send({ type: 'readVoltmeter' }), 'vm01');
  }

  readTacho() {
    return this.lens(this.send({ type: 'readTacho' }), 'tacho01');
  }

  capture() {
    const r = this.send({ type: 'capture' });
    if (r.ok) this.hintOnce('f24.hint.capture');
    return this.lens(r, 'scope01');
  }

  readRun(kind: RunReadF24, run = this.lastRun()) {
    return this.lens(this.send({ type: kind, run }), kind === 'readTorque' ? 'torque01' : 'scope01');
  }

  /** Rapidez de la manivela (rev/s): toma la manivela si hace falta. */
  crankTo(rps: number) {
    const w = this.w;
    const r = Math.max(-w.params.rpsMax, Math.min(w.params.rpsMax, round(rps, 0.05)));
    if (!w.hand.grip) {
      if (!this.send({ type: 'gripCrank', on: true }).ok) return { ok: false };
    }
    if (r !== 0) this.hintOnce('f24.hint.crank');
    return this.run(this.dispatch({ type: 'turnCrank', rps: Math.round(r * 100) / 100 }));
  }

  brakeTo(level: number) {
    return this.run(this.dispatch({ type: 'setBrake', level: Math.max(0, Math.min(1, round(level, 0.05))) }));
  }

  loadTo(idx: number) {
    const n = this.w.params.loads.length;
    return this.send({ type: 'setLoad', idx: ((Math.round(idx) % n) + n) % n });
  }

  toggleGrip() {
    const w = this.w;
    if (w.hand.grip && w.hand.rps !== 0) this.dispatch({ type: 'turnCrank', rps: 0 });
    return this.send({ type: 'gripCrank', on: !w.hand.grip });
  }

  /** Cartucho: con el cárter abierto, las escobillas arriba y el rotor quieto, monta el de `n` vueltas. */
  mountCartridge(n: TurnsN) {
    const w = this.w;
    if (w.rotor.n === n) return { ok: true };
    if (w.circuit.brushes === 'down' && !w.guard.closed && stoppedF24(w)) this.dispatch({ type: 'setBrushes', down: false });
    const r = this.send({ type: 'swapRotor', n }, 'clink');
    if (r.ok) this.hintOnce('f24.hint.rotorSetting');
    return r;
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
      this.driveKnob(k, sy);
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
    if (h === 'crank01') return this.crankTo(w.hand.rps + notch * 0.05), true;
    if (h === 'brake01') return this.brakeTo(w.brake + notch * 0.05), true;
    if (h === 'load01' && this.hoveredPart === 'knob') return this.loadTo(w.circuit.loadIdx + notch), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, trabas, palancas, bornes. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'crank01':
        if (part === 'handle' || part === 'arm') return this.toggleGrip();
        break;
      case 'guard01':
        if (part === 'latch') return this.send({ type: 'latchGuard', on: !w.guard.latched }, 'metal');
        if (part === 'pinHolder') return this.send({ type: 'setPin', on: !w.pinIn }, 'metal');
        return this.send({ type: 'setGuard', closed: !w.guard.closed }, 'clink');
      case 'pin01':
        return this.send({ type: 'setPin', on: !w.pinIn }, 'metal');
      case 'brake01':
        if (part === 'knob') return this.brakeTo(w.brake > 0 ? 0 : 0.5);
        break;
      case 'brushes01':
        return this.send({ type: 'setBrushes', down: w.circuit.brushes !== 'down' }, 'clink');
      case 'magnets01':
        if (part === 'yoke') return this.send({ type: 'flipMagnets' }, 'metal');
        return this.send({ type: 'setGap', wide: !w.magnets.gapWide }, 'metal');
      case 'cart50':
      case 'cart100':
      case 'cart200':
        return this.mountCartridge(CART[id]);
      case 'terminals01':
        if (part === 'postRed' || part === 'postBlack') return this.send({ type: 'voltmeterLeads', on: !w.voltmeter.leads }, 'clink');
        return this.send({ type: 'wireLoad', on: !w.circuit.loadWired }, 'clink');
      case 'probe01':
        return this.send({ type: 'clampProbe', on: !w.probe.clamped }, 'clink');
      case 'load01':
        if (part === 'knob') return this.loadTo(w.circuit.loadIdx + 1);
        if (part === 'switch') return this.send({ type: 'loadSwitch', on: !w.circuit.loadOn });
        if (part === 'clampL' || part === 'clampR') return this.send({ type: 'clampLoad', on: !w.circuit.clamped }, 'metal');
        break;
      case 'vm01':
        if (part === 'power') return this.send({ type: 'voltmeterPower', on: !w.voltmeter.on });
        if (w.voltmeter.on) return this.readVoltmeter();
        return this.host.onLens?.('vm01');
      case 'tacho01':
        if (!w.tacho.on) return this.send({ type: 'tachoPower', on: true });
        return this.readTacho();
      case 'torque01':
        if (stoppedF24(w) && !w.hand.grip) return this.send({ type: 'zeroTorque' });
        if (this.lastRun() !== undefined && !recordingF24(w)) return this.readRun('readTorque');
        return this.host.onLens?.('torque01');
      case 'scope01':
        if (part === 'power') return this.send({ type: 'scopePower', on: !w.scope.on });
        if (w.scope.on && part === 'display') return this.capture();
        return this.host.onLens?.('scope01');
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    if (hit.id === 'crank01' && (hit.part === 'handle' || hit.part === 'arm')) return 'crank';
    if (hit.id === 'brake01' && hit.part === 'knob') return 'brake';
    if (hit.id === 'load01' && hit.part === 'knob') return 'load';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    if (k.kind === 'crank') {
      k.v0 = w.hand.rps;
      this.hintOnce('f24.hint.crank');
    }
    if (k.kind === 'brake') k.v0 = w.brake;
    if (k.kind === 'load') k.v0 = w.circuit.loadIdx;
  }

  private driveKnob(k: Knob, sy: number) {
    switch (k.kind) {
      case 'crank':
        // Control fino: 100 px de arrastre = 1 rev/s.
        this.crankTo(k.v0 + (k.sy - sy) * 0.01);
        break;
      case 'brake':
        this.brakeTo(k.v0 + (k.sy - sy) * 0.005);
        break;
      case 'load': {
        const idx = Math.max(0, Math.min(this.w.params.loads.length - 1, Math.round(k.v0 + (k.sy - sy) / 30)));
        if (idx !== this.w.circuit.loadIdx) this.loadTo(idx);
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
      case 'v': return this.readVoltmeter(), true;
      case 't': return this.readTacho(), true;
      case 'c': return this.capture(), true;
      case 'g': return this.toggleGrip(), true;
      case '+': return this.crankTo(this.w.hand.rps + 0.05), true;
      case '-': return this.crankTo(this.w.hand.rps - 0.05), true;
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

  // ─────────────── Tomar y soltar (cartuchos del soporte) ───────────────

  grabbable(id: string): boolean {
    const n = CART[id];
    return n !== undefined && this.w.rotor.n !== n && !!this.w.rack[n];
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
    this.hintOnce('f24.hint.cartridge');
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
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...restRoom(this.w, h.id), rotationRad: 0 }, support: h.from.support === 'hand' ? 'rack01' : h.from.support });
  }

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve a su lugar). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    if (CART[id] === undefined) return null;
    const C = G.coil;
    if (p.x > C.x0 - 8 && p.x < C.x1 + 8 && Math.abs(p.y - G.axisY) < 10) return 'rotor01';
    return null;
  }

  /** Destino al soltar: sobre el rotor, lo monta; en cualquier otro lugar, vuelve a su asiento del soporte. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (target === 'rotor01') return void this.mountCartridge(CART[h.id]);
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

  /** ¿Hay un giro o una captura en curso? (el panel lo muestra). */
  busy(): boolean {
    const w = this.w;
    return spinningF24(w) || !!recordingF24(w);
  }
}
