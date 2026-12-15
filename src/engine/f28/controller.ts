/**
 * Interacción de F28: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Brazo del detector: arrastre alrededor de la mesa (engranado: el brazo gira un cuarto de lo que gira la mano) o
 *   rueda (0,01° por muesca). Perilla de la mesa: arrastre horizontal (con la traba suelta); traba: clic.
 * - Rendija: perilla con arrastre vertical o rueda (ancho); placa: clic abre o tapa la rendija.
 * - Lámpara de Hg y punta de la fibra: se llevan en la mano y se sueltan en el asiento frente a la rendija.
 * - Lector, simulador solar, fuente, luxómetro e interruptor de la sala: botones con clic; pantallas con clic (lente).
 * - Riel: el carro del sensor se arrastra; el cabezal se gira con arrastre horizontal; clic sobre la regla la lee con la
 *   dirección REAL de la cámara (paralaje). La tapa se pone o se saca con clic.
 * - Polarizadores y filtro: se llevan de la bandeja a un asiento del riel (y de vuelta); montados, el aro se gira con
 *   arrastre vertical o rueda; clic sobre el filtro cambia el color.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F28Host, F28Lens } from './host';
import type { F28Lab3D } from './F28Lab3D';
import type { F28Command, F28DispatchResult } from '../../simulation/f28-world/commands';
import type { F28ObjKind, F28World, Pose, RailSeat } from '../../simulation/f28-world/types';
import { GEOF28, railX } from '../../simulation/f28-world/geometry';
import { eyePoint, homeOf, objRoom, type EyeKeyF28 } from './layout';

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
  kind: F28ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'arm' | 'table' | 'slit' | 'sensor' | 'head' | 'ring';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  /** Punto (o ángulo) de agarre sobre el plano de trabajo y valor inicial. */
  x0: number;
  v0: number;
}

const CLICK_PX = 6;
const G = GEOF28;
const round = (v: number, step: number) => Math.round(v / step) * step;
const OPTICS = new Set(['pol1', 'pol2', 'filter01']);
const PROFILES = ['AM0', 'AM15', 'X'] as const;

export class F28Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F28 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F28Host, private lab: F28Lab3D) {}

  private get w(): F28World {
    return this.host.runtime.world;
  }

  private dispatch(c: F28Command): F28DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f28.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F28Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: 300, y: -200, z: 60 };
  }

  /** Paralaje (°, con signo) entre la vista y la normal de la escala, medido a lo largo del eje en que la escala crece. */
  private parallax(p: { x: number; y: number; z: number }, axis: { x: number; y: number; z: number }) {
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.asin(Math.max(-1, Math.min(1, (v.x * axis.x + v.y * axis.y + v.z * axis.z) / len))) * 180) / Math.PI;
  }

  /** Regla del riel: la escala crece a lo largo de x; mirar de costado corre la lectura. */
  viewOf(target: EyeKeyF28) {
    return this.parallax(eyePoint(this.w, target), { x: 1, y: 0, z: 0 });
  }

  // ─────────────── Lecturas y botones ───────────────

  private lens(r: F28DispatchResult, target: F28Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readAngle() {
    return this.lens(this.send({ type: 'readAngle' }, null), 'readout01');
  }

  readLight() {
    return this.lens(this.send({ type: 'readLight' }, null), 'lux01');
  }

  readRuler(target: 'sensor' | 'filament' | 'housing') {
    const key: EyeKeyF28 = target === 'sensor' ? 'ruler:sensor' : 'ruler:filament';
    return this.lens(this.send({ type: 'readRuler', target, viewDeg: Math.round(this.viewOf(key) * 10) / 10 }, null), 'ruler');
  }

  readRing(id: 'pol1' | 'pol2' = 'pol2') {
    return this.lens(this.send({ type: 'readRing', id }, null), 'ring');
  }

  armTo(deg: number) {
    return this.run(this.dispatch({ type: 'rotateArm', deg: round(deg, 0.001) }));
  }

  cycleGain() {
    const g = this.w.params.det.gains;
    return this.send({ type: 'setGain', gain: g[(g.indexOf(this.w.spectro.gain) + 1) % g.length] });
  }

  cycleProfile() {
    return this.send({ type: 'setProfile', profile: PROFILES[(PROFILES.indexOf(this.w.solar.profile) + 1) % PROFILES.length] });
  }

  cycleRange() {
    const n = this.w.params.lux.ranges.length;
    return this.send({ type: 'setLuxRange', idx: (this.w.lux.rangeIdx + 1) % n });
  }

  voltsTo(v: number) {
    return this.run(this.dispatch({ type: 'setVolts', v: Math.max(0, Math.min(this.w.params.supplyMaxV, round(v, 0.1))) }));
  }

  slitTo(um: number) {
    return this.run(this.dispatch({ type: 'setSlit', um: round(um, 10) }));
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
    if (h === 'arm01') return this.armTo(w.spectro.armDeg + notch * 0.01), true;
    if (h === 'slit01' && part === 'knob') return this.slitTo(w.spectro.slitUm + notch * 10), true;
    if (h === 'grating01' && part === 'knob') return this.run(this.dispatch({ type: 'rotateTable', deg: w.spectro.tableDeg + notch * 0.1 })), true;
    if (h === 'supply01') return this.voltsTo(w.rail.volts + notch * 0.1), true;
    if ((h === 'pol1' || h === 'pol2') && w.pols[h].seat) return this.run(this.dispatch({ type: 'rotatePolarizer', id: h, deg: w.pols[h].deg + notch * 1 })), true;
    if (h === 'luxhead01' && part === 'carriage') return this.run(this.dispatch({ type: 'moveSensor', cm: w.rail.sensorCm + notch * 0.5 })), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, trabas, pantallas, reglas. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'slit01':
        if (part === 'plate') return void this.send({ type: 'slitShutter', closed: !w.spectro.shutter });
        return;
      case 'grating01':
        if (part === 'lock') return void this.send({ type: 'lockTable', on: !w.spectro.tableLocked }, 'metal');
        return;
      case 'hglamp01':
        return void this.send({ type: 'hgPower', on: !w.hg.on });
      case 'readout01':
        if (part === 'power') return void this.send({ type: 'detectorPower', on: !w.spectro.power });
        if (part === 'gain') return void this.cycleGain();
        if (part === 'zeroDark') return void this.send({ type: 'zeroDark' });
        if (part === 'zeroAngle') return void this.send({ type: 'zeroAngle' });
        if (part === 'read') return void this.readAngle();
        return this.host.onLens?.('readout01');
      case 'solar01':
        if (part === 'lamp') return void this.send({ type: 'solarLamp', on: !w.solar.lampOn });
        if (part === 'shutter') return void this.send({ type: 'solarShutter', open: !w.solar.shutter }, 'metal');
        if (part === 'profile') return void this.cycleProfile();
        if (part === 'label') {
          this.dispatch({ type: 'inspect', target: 'solar01' });
          return this.host.onLens?.('solar01');
        }
        return;
      case 'supply01':
        if (part === 'power') return void this.send({ type: 'supplyPower', on: !w.rail.supplyOn });
        if (part === 'vUp') return void this.voltsTo(w.rail.volts + 0.5);
        if (part === 'vDown') return void this.voltsTo(w.rail.volts - 0.5);
        return this.host.onLens?.('supply01');
      case 'lux01':
        if (part === 'power') return void this.send({ type: 'luxPower', on: !w.lux.power });
        if (part === 'mode') return void this.send({ type: 'setLuxMode', mode: w.lux.mode === 'lux' ? 'irr' : 'lux' });
        if (part === 'range') return void this.cycleRange();
        if (part === 'zero') return void this.send({ type: 'zeroLux' });
        if (part === 'read') return void this.readLight();
        return this.host.onLens?.('lux01');
      case 'rail01':
        return void this.readRuler('sensor');
      case 'luxhead01':
      case 'cap01':
        return void this.send({ type: 'placeCap', on: !w.lux.capOn }, 'clink');
      case 'bulb01':
      case 'panel01':
        if ((id === 'bulb01') !== (w.rail.source === 'bulb')) return void this.send({ type: 'swapRailSource' }, 'clink');
        return;
      case 'filter01':
        if (w.filter.seat) {
          const order = ['red', 'green', 'blue'] as const;
          return void this.send({ type: 'setFilter', color: order[(order.indexOf(w.filter.color) + 1) % 3] }, 'clink');
        }
        return;
      case 'pol1':
      case 'pol2':
        if (w.pols[id].seat) return void this.readRing(id);
        return;
      case 'lights01':
        return void this.send({ type: 'roomLights', on: !w.rail.roomLights });
    }
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    const w = this.w;
    if (hit.id === 'arm01') return 'arm';
    if (hit.id === 'grating01' && hit.part === 'knob') return 'table';
    if (hit.id === 'slit01' && hit.part === 'knob') return 'slit';
    if (hit.id === 'luxhead01' && hit.part === 'carriage') return 'sensor';
    if (hit.id === 'luxhead01' && hit.part === 'head') return 'head';
    if ((hit.id === 'pol1' || hit.id === 'pol2') && hit.part === 'frame' && w.pols[hit.id].seat) return 'ring';
    return null;
  }

  private armAngleAt(sx: number, sy: number) {
    const p = this.view?.toBench(sx, sy, G.arm.z1) ?? { x: G.table.cx + 1, y: G.table.cy };
    return (Math.atan2(p.y - G.table.cy, p.x - G.table.cx) * 180) / Math.PI;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    if (k.kind === 'arm') {
      k.x0 = this.armAngleAt(k.sx, k.sy);
      k.v0 = w.spectro.armDeg;
      this.hintOnce('f28.hint.arm');
    }
    if (k.kind === 'table') k.v0 = w.spectro.tableDeg;
    if (k.kind === 'slit') k.v0 = w.spectro.slitUm;
    if (k.kind === 'sensor') {
      k.x0 = this.view?.toBench(k.sx, k.sy, G.rail.h).x ?? 0;
      k.v0 = w.rail.sensorCm;
    }
    if (k.kind === 'head') k.v0 = w.rail.headDeg;
    if (k.kind === 'ring') k.v0 = w.pols[k.id as 'pol1' | 'pol2'].deg;
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'arm': {
        // Engranaje fino: el brazo gira un cuarto de lo que gira la mano alrededor de la mesa.
        let d = this.armAngleAt(sx, sy) - k.x0;
        if (d > 180) d -= 360;
        if (d < -180) d += 360;
        this.armTo(k.v0 + d * 0.25);
        break;
      }
      case 'table':
        this.run(this.dispatch({ type: 'rotateTable', deg: round(k.v0 + (sx - k.sx) * 0.02, 0.01) }));
        break;
      case 'slit':
        this.slitTo(k.v0 + (k.sy - sy) * 4);
        break;
      case 'sensor': {
        const p = v.toBench(sx, sy, G.rail.h);
        this.run(this.dispatch({ type: 'moveSensor', cm: round(k.v0 + (p.x - k.x0), 0.1) }));
        break;
      }
      case 'head':
        this.run(this.dispatch({ type: 'rotateHead', deg: round(k.v0 + (sx - k.sx) * 0.3, 0.1) }));
        break;
      case 'ring':
        this.run(this.dispatch({ type: 'rotatePolarizer', id: k.id as 'pol1' | 'pol2', deg: round(k.v0 + (k.sy - sy) * 0.5, 0.1) }));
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
    const w = this.w;
    switch (k) {
      case 'a': return this.readAngle(), true;
      case 'l': return this.readLight(), true;
      case 'x': return this.readRuler('sensor'), true;
      case '[': return this.armTo(w.spectro.armDeg - (shift ? 0.1 : 0.01)), true;
      case ']': return this.armTo(w.spectro.armDeg + (shift ? 0.1 : 0.01)), true;
    }
    return false;
  }

  onKeyUp(): boolean {
    return false;
  }

  // ─────────────── Tomar y soltar (lámpara de Hg, fibra, polarizadores, filtro, tapa) ───────────────

  grabbable(id: string): boolean {
    return id === 'hglamp01' || id === 'fiber01' || id === 'cap01' || OPTICS.has(id);
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    const w = this.w;
    // Lo que estaba puesto sale de su asiento al tomarlo.
    if (id === 'hglamp01' && w.hg.seated && !this.run(this.dispatch({ type: 'placeSource', which: 'hg', on: false })).ok) return false;
    if (id === 'fiber01' && w.solar.fiberSeated && !this.run(this.dispatch({ type: 'placeSource', which: 'fiber', on: false })).ok) return false;
    if (id === 'cap01' && w.lux.capOn && !this.run(this.dispatch({ type: 'placeCap', on: false })).ok) return false;
    if (OPTICS.has(id)) {
      const seat = id === 'filter01' ? w.filter.seat : w.pols[id as 'pol1' | 'pol2'].seat;
      if (seat && !this.run(this.dispatch({ type: 'placeOptic', id: id as 'pol1', seat: null })).ok) return false;
    }
    const start = objRoom(this.w, id);
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: 0 }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    this.held = { id, kind: o.kind, z: Math.max(start.z, 6) + 8, curZ: start.z, x: start.x, y: start.y, keyboard, from };
    this.view?.setOrbitEnabled(false);
    this.host.onHeldChange?.(id);
    this.host.sound('click');
    if (OPTICS.has(id)) this.hintOnce('f28.hint.optic');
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
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support: h.from.support === 'hand' ? 'bench' : h.from.support });
  }

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve a su lugar). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    const S = G.hg.seat;
    const nearSeat = p.x > S[0] - 6 && p.x < S[1] + 6 && p.y > S[2] - 6 && p.y < S[3] + 6;
    if ((id === 'hglamp01' || id === 'fiber01') && nearSeat) return 'seat';
    if (id === 'cap01' && Math.abs(p.x - railX(this.w.rail.sensorCm)) < 8 && Math.abs(p.y - G.rail.y) < 10) return 'head';
    if (OPTICS.has(id) && Math.abs(p.y - G.rail.y) < 10) {
      let best: RailSeat | null = null;
      let bd = 5;
      for (const s of Object.keys(G.seats) as RailSeat[]) {
        const d = Math.abs(p.x - railX(G.seats[s]));
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
      return best;
    }
    return null;
  }

  /** Destino al soltar. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (h.id === 'hglamp01' && target) return void this.send({ type: 'placeSource', which: 'hg', on: true }, 'clink');
    if (h.id === 'fiber01' && target) return void this.send({ type: 'placeSource', which: 'fiber', on: true }, 'clink');
    if (h.id === 'cap01' && target) return void this.send({ type: 'placeCap', on: true }, 'clink');
    if (OPTICS.has(h.id) && target) return void this.send({ type: 'placeOptic', id: h.id as 'pol1', seat: target as RailSeat }, 'clink');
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

  /** ¿Hay una fuente encendida? (el panel lo muestra). */
  busy(): boolean {
    const w = this.w;
    return w.hg.on || w.solar.lampOn || w.rail.supplyOn;
  }
}
