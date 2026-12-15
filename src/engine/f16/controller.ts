/**
 * Interacción de F16: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Plancha: clic en el botón enciende o apaga; la perilla se gira con arrastre vertical o rueda (consigna).
 * - Termómetro: clic lee con la dirección REAL del ojo (paralaje si se mira de arriba o de abajo).
 * - Bloques: se toman con la pinza (arrastre) y se sueltan sobre el baño, el vaso, el platillo o su soporte; la
 *   altura desde la que se sueltan cuenta (salpica si es más de 3 cm). Con Mayúsculas se toman con la mano.
 * - Sondas: se llevan en la mano y se sueltan en el hielo, el baño, el vaso o el soporte; clic lee.
 * - Vaso: se arrastra de la camisa al platillo y de vuelta. Tapa: clic la pone o la saca. Agitador: clic agita.
 * - Jarra: arrastre vertical elige el volumen de la probeta; clic la llena. Probeta: clic lee (paralaje); arrastrada
 *   y soltada sobre el vaso, vuelca. Desecho: clic vacía el vaso.
 * - Barras: clic en la traba. Fuente: clic en el botón; arrastrada a lo largo del riel se acopla a la barra más
 *   cercana. Termopares: se prenden donde se sueltan sobre una barra; prendidos, se corren con arrastre.
 * - Medidor, balanza y registrador: tomas, tara y botones con clic. Clic y arrastre se distinguen por 6 px.
 * Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F16Host, F16Lens } from './host';
import type { F16Lab3D } from './F16Lab3D';
import type { F16Command, F16DispatchResult } from '../../simulation/f16-world/commands';
import type { BarId, BlockId, F16ObjKind, F16World, Pose, ProbeId, TcId } from '../../simulation/f16-world/types';
import { GEOF16, blockBase, blockSideCm } from '../../simulation/f16-world/geometry';
import { recordingF16 } from '../../simulation/f16-world/world';
import { eyePoint, objRoom, type EyeKeyF16 } from './layout';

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
  kind: F16ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'setpoint' | 'fill' | 'tcSlide' | 'source';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  x0: number;
  v0: number;
}

const CLICK_PX = 6;
const G = GEOF16;
const round = (v: number, step: number) => Math.round(v / step) * step;
const BLOCKS = new Set(['blockAl', 'blockCu']);
const PROBES = new Set(['probe1', 'probe2']);
const TCS = new Set(['tc1', 'tc2', 'tc3']);

export class F16Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F16 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Termopar cuyo canal se lee en la pantalla del registrador. */
  pick: { channel: TcId } = { channel: 'tc3' };
  /** Mililitros que se cargan en la probeta con un clic en la jarra. */
  fillMl = 200;
  /** Toma el próximo bloque con la mano (sin pinza). */
  bareHand = false;
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F16Host, private lab: F16Lab3D) {}

  private get w(): F16World {
    return this.host.runtime.world;
  }

  private dispatch(c: F16Command): F16DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f16.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F16Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: 250, y: -200, z: 60 };
  }

  /** Paralaje (°, con signo) entre la vista y la normal de la escala, medido a lo largo del eje en que la escala crece. */
  private parallax(p: { x: number; y: number; z: number }, axis: { x: number; y: number; z: number }) {
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.asin(Math.max(-1, Math.min(1, (v.x * axis.x + v.y * axis.y + v.z * axis.z) / len))) * 180) / Math.PI;
  }

  /** Termómetro y probeta crecen hacia arriba; la regla, a lo largo de x. */
  viewOf(target: EyeKeyF16) {
    const axis = target.startsWith('ruler') ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 };
    return Math.round(this.parallax(eyePoint(this.w, target), axis) * 10) / 10;
  }

  // ─────────────── Lecturas y botones ───────────────

  private lastRun(): number | undefined {
    const w = this.w;
    return w.runOrder[w.runOrder.length - 1];
  }

  private lens(r: F16DispatchResult, target: F16Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readThermometer() {
    return this.lens(this.send({ type: 'readThermometer', viewDeg: this.viewOf('thermo01') }), 'thermo01');
  }

  readCylinder() {
    return this.lens(this.send({ type: 'readCylinder', viewDeg: this.viewOf('cyl01') }), 'cyl01');
  }

  readMass() {
    return this.lens(this.send({ type: 'readMass' }), 'balance01');
  }

  readProbe(id: ProbeId) {
    return this.lens(this.send({ type: 'readProbe', id }), 'meter01');
  }

  /** Regla: posición del índice de un termopar prendido, con la vista real. */
  readRuler(target: TcId) {
    return this.lens(this.send({ type: 'readRuler', target, viewDeg: this.viewOf(`ruler:${target}` as EyeKeyF16) }), 'ruler');
  }

  readDelay(channel = this.pick.channel, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readDelay', channel, run }), 'logger01');
  }

  readBarTemp(channel = this.pick.channel, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readBarTemp', channel, run }), 'logger01');
  }

  cycleInterval() {
    const all = this.w.params.intervals;
    const i = all.indexOf(this.w.logger.intervalS);
    return this.send({ type: 'setInterval', s: all[(i + 1) % all.length] });
  }

  toggleRecording() {
    return this.send({ type: recordingF16(this.w) ? 'stopRecording' : 'startRecording' });
  }

  setpointTo(c: number) {
    return this.run(this.dispatch({ type: 'setBathSetpoint', c: round(c, 0.5) }));
  }

  fillTo(ml: number) {
    this.fillMl = Math.max(0, Math.min(250, round(ml, 5)));
    return this.fillMl;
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
    const h = this.hovered;
    if (h === 'hotplate01' && this.hoveredPart === 'knob') return this.setpointTo(this.w.bath.setpointC + notch * 0.5), true;
    if (h === 'jug01') return this.fillTo(this.fillMl + notch * 5), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, trabas, tomas, lecturas. */
  click(id: string, part?: string) {
    const w = this.w;
    if (PROBES.has(id)) return this.readProbe(id as ProbeId);
    if (TCS.has(id)) {
      this.pick.channel = id as TcId;
      if (w.tcs[id as TcId].bar) return this.readRuler(id as TcId);
      return this.host.onLens?.('logger01');
    }
    switch (id) {
      case 'hotplate01':
        if (part === 'power') return this.send({ type: 'hotplatePower', on: !w.bath.on });
        if (part === 'knob') return this.setpointTo(w.bath.setpointC + 5 > w.params.bath.maxC ? 40 : w.bath.setpointC + 5);
        break;
      case 'thermo01':
      case 'bath01':
        return this.readThermometer();
      case 'lid01':
        return this.send({ type: 'setLid', on: !w.cup.lid }, 'clink');
      case 'stirrer01':
        return this.send({ type: 'stir', strokes: 6 }, null);
      case 'meter01':
        if (part === 'plug:probe1') return this.send({ type: 'connectProbe', id: 'probe1', on: !w.probes.probe1.connected }, 'clink');
        if (part === 'plug:probe2') return this.send({ type: 'connectProbe', id: 'probe2', on: !w.probes.probe2.connected }, 'clink');
        return this.host.onLens?.('meter01');
      case 'balance01':
        if (part === 'tare') return this.send({ type: 'tareBalance' });
        return this.readMass();
      case 'cup01':
        if (w.cup.place === 'balance') return this.readMass();
        break;
      case 'jug01':
        return this.send({ type: 'fillCylinder', ml: this.fillMl }, 'clink');
      case 'cyl01':
        if (w.cylinder.ml > 0) return this.readCylinder();
        break;
      case 'waste01':
        return this.send({ type: 'emptyCup' }, 'clink');
      case 'barAl':
      case 'barCu':
        if (part === 'lock' || part === 'base') return this.send({ type: 'lockStand', bar: id, on: !w.bars[id].locked }, 'metal');
        break;
      case 'source01':
        if (part === 'power' || part === 'body') return this.send({ type: 'sourcePower', on: !w.source.on });
        break;
      case 'ruler01':
        return this.readRuler(this.pick.channel);
      case 'logger01':
        if (part === 'rec') return this.toggleRecording();
        if (part === 'rate') return this.cycleInterval();
        if (part === 'zero') return this.send({ type: 'zeroTcs' });
        if (part?.startsWith('plug:')) {
          const tc = part.slice(5) as TcId;
          return this.send({ type: 'connectTc', id: tc, on: !w.tcs[tc].connected }, 'clink');
        }
        return this.host.onLens?.('logger01');
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    const w = this.w;
    if (hit.id === 'hotplate01' && hit.part === 'knob') return 'setpoint';
    if (hit.id === 'jug01') return 'fill';
    if (TCS.has(hit.id) && w.tcs[hit.id as TcId].bar) return 'tcSlide';
    if (hit.id === 'source01' && hit.part !== 'power') return 'source';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    const p = this.view?.toBench(k.sx, k.sy, G.bars.z);
    k.x0 = p?.x ?? 0;
    if (k.kind === 'setpoint') k.v0 = w.bath.setpointC;
    if (k.kind === 'fill') k.v0 = this.fillMl;
    if (k.kind === 'tcSlide') k.v0 = w.tcs[k.id as TcId].xCm;
    if (k.kind === 'source') {
      k.x0 = p?.y ?? 0;
      this.hintOnce('f16.hint.source');
    }
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'setpoint':
        this.setpointTo(k.v0 + (k.sy - sy) * 0.2);
        break;
      case 'fill':
        this.fillTo(k.v0 + (k.sy - sy) * 0.8);
        this.host.notify('info', 'f16.hint.fillMl', { ml: this.fillMl });
        break;
      case 'tcSlide': {
        const p = v.toBench(sx, sy, G.bars.z);
        this.run(this.dispatch({ type: 'moveTc', id: k.id as TcId, xCm: round(k.v0 + (p.x - k.x0), 0.1) }));
        break;
      }
      case 'source':
        break;
    }
  }

  private endKnob(k: Knob) {
    if (k.kind !== 'source' || !this.view || !this.pointer) return;
    // La fuente corre por su riel: se acopla a la barra cuyo eje queda más cerca (o se estaciona).
    const p = this.view.toBench(this.pointer.x, this.pointer.y, G.bars.z);
    const near = (['barAl', 'barCu'] as const).find((b) => Math.abs(p.y - G.bars.y[b]) < 5) ?? null;
    if (near !== this.w.source.bar) this.send({ type: 'coupleSource', bar: near, end: 'metal' }, 'metal');
  }

  onKeyDown(key: string, shift: boolean): boolean {
    const k = key.toLowerCase();
    const h = this.held;
    if (h) {
      const step = shift ? 10 : 2;
      if (key === 'Enter') return this.drop(), true;
      if (key === 'Escape') return this.cancel(), true;
      if (key === 'PageUp') return (h.z += 1), true;
      if (key === 'PageDown') return (h.z = Math.max(0, h.z - 1)), true;
      const d = { ArrowLeft: [-step / 2, 0], ArrowRight: [step / 2, 0], ArrowUp: [0, step / 2], ArrowDown: [0, -step / 2] }[key];
      if (d) {
        h.x += d[0];
        h.y += d[1];
        return true;
      }
      return false;
    }
    switch (k) {
      case 'm': return this.readMass(), true;
      case 't': return this.readThermometer(), true;
      case 's': return this.send({ type: 'stir', strokes: 6 }, null), true;
      case 'l': return this.send({ type: 'setLid', on: !this.w.cup.lid }, 'clink'), true;
      case 'r': return this.toggleRecording(), true;
      case 'd': return this.readDelay(), true;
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

  // ─────────────── Tomar y soltar ───────────────

  grabbable(id: string): boolean {
    const w = this.w;
    if (BLOCKS.has(id)) return !w.holding || w.holding === id;
    if (PROBES.has(id) || TCS.has(id)) return true;
    if (id === 'cup01') return !w.cup.lid;
    return id === 'cyl01' || id === 'lid01';
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    const w = this.w;
    if (id === 'lid01') {
      // La tapa no se lleva: un arrastre la saca o la pone, como un clic.
      this.send({ type: 'setLid', on: !w.cup.lid }, 'clink');
      return false;
    }
    if (BLOCKS.has(id)) {
      // Con la pinza (o con la mano, si se pidió): el dominio decide si quema.
      const tool = this.bareHand ? 'hand' : 'tongs';
      this.bareHand = false;
      if (!this.run(this.dispatch({ type: 'grabBlock', id: id as BlockId, tool })).ok) return false;
      if (tool === 'tongs') this.hintOnce('f16.hint.tongs');
    }
    const start = BLOCKS.has(id) ? { ...o.pose } : objRoom(this.w, id, true);
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: 0 }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    const lift = BLOCKS.has(id) ? 8 : PROBES.has(id) ? 14 : id === 'cyl01' ? 6 : 4;
    this.held = { id, kind: o.kind, z: Math.max(start.z, 0) + lift, curZ: start.z, x: start.x, y: start.y, keyboard, from };
    this.view?.setOrbitEnabled(false);
    this.host.onHeldChange?.(id);
    this.host.sound('click');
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
    // Un bloque sostenido vuelve a su soporte (la pinza lo deja donde estaba).
    if (BLOCKS.has(h.id) && this.w.holding === h.id) this.send({ type: 'placeBlock', id: h.id as BlockId, place: 'rack', dropCm: 1 }, 'clink');
  }

  /** Devuelve la pieza a su apoyo lógico (el dominio guarda dónde está cada cosa). */
  private release(h: HeldF) {
    if (BLOCKS.has(h.id)) return;
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...h.from.pose, rotationRad: 0 }, support: 'bench' });
  }

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve a su lugar). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    const inCyl = (x: number, y: number, r: number) => Math.hypot(p.x - x, p.y - y) < r;
    const nearBench = (b: readonly number[], m = 3) => p.x > b[0] - m && p.x < b[1] + m && p.y > b[2] - m && p.y < b[3] + m;
    if (BLOCKS.has(id)) {
      if (inCyl(G.bath.x, G.bath.y, G.bath.r + 2)) return 'bath';
      if (inCyl(G.cal.x, G.cal.y, G.cal.r + 2)) return 'cal';
      if (inCyl(G.balance.pan.x, G.balance.pan.y, G.balance.pan.r + 3)) return 'balance';
      if (nearBench(G.blockRack.box, 4)) return 'rack';
      return null;
    }
    if (PROBES.has(id)) {
      if (inCyl(G.ice.x, G.ice.y, G.ice.r + 2)) return 'ice';
      if (inCyl(G.bath.x, G.bath.y, G.bath.r + 2)) return 'bath';
      if (inCyl(G.cal.x, G.cal.y, G.cal.r + 2)) return 'cal';
      if (nearBench(G.rack.base, 4)) return 'rack';
      return null;
    }
    if (id === 'cup01') {
      if (inCyl(G.balance.pan.x, G.balance.pan.y, G.balance.pan.r + 4)) return 'balance';
      if (inCyl(G.cal.x, G.cal.y, G.cal.r + 4)) return 'jacket';
      return null;
    }
    if (id === 'cyl01') {
      if (inCyl(G.cal.x, G.cal.y, G.cal.r + 3) || (this.w.cup.place === 'balance' && inCyl(G.balance.pan.x, G.balance.pan.y, G.balance.pan.r + 3))) return 'cup';
      return null;
    }
    if (TCS.has(id)) {
      const xc = p.x - G.bars.x0;
      if (xc < 0.5 || xc > G.bars.len) return xc > G.bars.len + 20 ? 'park' : null;
      const bar = (['barAl', 'barCu'] as const).find((b) => Math.abs(p.y - G.bars.y[b]) < 4);
      return bar ? `${bar}@${round(xc, 0.1).toFixed(1)}` : null;
    }
    return null;
  }

  /** Destino al soltar. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (BLOCKS.has(h.id)) {
      const id = h.id as BlockId;
      if (!target) {
        // Soltado fuera de un lugar: queda sostenido con la pinza donde estaba.
        this.dispatch({ type: 'setPose', id, pose: { ...p, rotationRad: 0 }, support: 'hand' });
        return;
      }
      // Con la pinza, el bloque se baja hasta el agua o el apoyo (1 cm): soltarlo desde arriba (F16-E39) es una
      // acción explícita del panel, no un efecto de la altura a la que el ratón lleva la pieza.
      const dropCm = 1;
      const r = this.send({ type: 'placeBlock', id, place: target as 'rack' | 'bath' | 'cal' | 'balance', dropCm }, 'clink');
      if (r.ok) this.dispatch({ type: 'setPose', id, pose: { ...blockBase(this.w, id), rotationRad: 0 }, support: 'bench' });
      return;
    }
    if (PROBES.has(h.id) && target) return void this.send({ type: 'placeProbe', id: h.id as ProbeId, place: target as 'rack' | 'ice' | 'bath' | 'cal' }, 'clink');
    if (h.id === 'cup01' && target) return void this.send({ type: 'moveCup', to: target as 'jacket' | 'balance' }, 'clink');
    if (h.id === 'cyl01' && target === 'cup') return void this.send({ type: 'pourCylinder' }, null);
    if (TCS.has(h.id) && target) {
      if (target === 'park') return void this.send({ type: 'clipTc', id: h.id as TcId, bar: null }, 'clink');
      const [bar, x] = target.split('@');
      return void this.send({ type: 'clipTc', id: h.id as TcId, bar: bar as BarId, xCm: Number(x) }, 'clink');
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

  /** ¿Hay un registro, una mezcla o un bloque en la mano? (el panel lo muestra). */
  busy(): boolean {
    const w = this.w;
    return !!recordingF16(w) || !!w.holding;
  }

  /** Lado del bloque (cm), para la escena. */
  blockSide(id: BlockId) {
    return blockSideCm(this.w, id);
  }
}
