/**
 * Interacción de F26: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Módulos (resistores, puente, capacitores): se toman de la bandeja o del zócalo y se sueltan en un zócalo del
 *   tablero (el más cercano del tipo que corresponde); soltados en otro lugar vuelven a la bandeja. Con el capacitor en
 *   la mano, la tecla F lo gira (polaridad).
 * - Conmutador: clic en el contacto de carga o de descarga lleva la palanca allí; clic en la palanca, al centro
 *   (abierto). Llave de descarga: clic la aprieta o la suelta.
 * - Fuente: botones de encendido y de modo; perillas de tensión y de frecuencia con arrastre vertical o rueda.
 * - Osciloscopio: botones de marcha/parada y de disparo; perillas de tiempo y de tensión por división. Las puntas y la
 *   pinza de masa se llevan en la mano y se sueltan sobre un borne (S, N1, N2, GND); lejos de los bornes vuelven al gancho.
 * - Multímetro: el selector gira con clic; la pantalla lee; las puntas se sueltan sobre el capacitor, el resistor, el
 *   puente del lazo (en serie) o el borne de la fuente.
 * - Placas: la perilla del tornillo mueve el carro (arrastre vertical o rueda), la traba y la pinza de la batería con
 *   clic, la placa móvil se gira con arrastre horizontal, la lámina se desliza con arrastre en profundidad, el índice
 *   del vernier se lee con la dirección REAL de la cámara (paralaje). La galga y el capacitor patrón se llevan en la
 *   mano y se sueltan entre las placas o sobre la entrada del electrómetro.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F26Host, F26Lens } from './host';
import type { F26Lab3D } from './F26Lab3D';
import type { F26Command, F26DispatchResult } from '../../simulation/f26-world/commands';
import type { F26ObjKind, F26World, MeterMode, NodeId, Pose, ProbeAt, SlotId, TipAt } from '../../simulation/f26-world/types';
import { GEOF26, movableFaceX } from '../../simulation/f26-world/geometry';
import { recordingF26, vernierF26 } from '../../simulation/f26-world/world';
import { eyePoint, homeOf, objRoom, type EyeKeyF26 } from './layout';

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
  /** Capacitor girado en la mano (polaridad invertida al enchufarlo). */
  reversed: boolean;
}

type KnobKind = 'volt' | 'freq' | 'tdiv' | 'vdiv1' | 'vdiv2' | 'gap' | 'tilt' | 'slab';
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
const G = GEOF26;
const round = (v: number, step: number) => Math.round(v / step) * step;
const SLOT_OF_KIND: Record<string, SlotId[]> = { resistor: ['rs', 'rp'], jumper: ['rs', 'rp'], capacitor: ['c'] };
const METER_ORDER: MeterMode[] = ['off', 'V', 'A', 'ohm'];
const TIP_OF: Record<string, 'ch1' | 'ch2'> = { ch1p: 'ch1', ch2p: 'ch2' };

export class F26Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F26 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Canal y nivel que se leen en la pantalla del osciloscopio (cursor en s, cruce en V). */
  pick = { ch: 'ch2' as 'ch1' | 'ch2', tS: 1, levelV: 3.16 };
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

  /** Vernier: la escala crece a lo largo de x; mirar de costado corre la lectura. */
  viewOf(target: EyeKeyF26) {
    return this.parallax(eyePoint(this.w, target), { x: 1, y: 0, z: 0 });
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

  readElectrometer(qty: 'Q' | 'V') {
    return this.lens(this.send({ type: 'readElectrometer', qty }), 'elec01');
  }

  /** Vernier: separación con la vista real (caras internas o externas). */
  readGap(faces: 'inner' | 'outer' = 'inner') {
    const viewDeg = Math.round(this.viewOf('vernier') * 10) / 10;
    return this.lens(this.send({ type: 'readGap', faces, viewDeg }), 'vernier');
  }

  readCursor(ch = this.pick.ch, tS = this.pick.tS, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readCursor', ch, tS, run }), 'scope01');
  }

  readCrossing(ch = this.pick.ch, levelV = this.pick.levelV, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readCrossing', ch, levelV, run }), 'scope01');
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
    return this.run(this.dispatch({ type: 'setVdiv', ch, v: this.stepList(this.w.params.scope.vdivs, this.w.scope[ch].vdiv, n) }));
  }

  voltTo(v: number) {
    return this.run(this.dispatch({ type: 'setSupplyV', v: Math.max(0, Math.min(this.w.params.supply.vMax, round(v, 0.1))) }));
  }

  freqTo(hz: number) {
    return this.run(this.dispatch({ type: 'setSupplyFreq', hz: Math.round(hz) }));
  }

  /** Tornillo del carro: lleva la escala del vernier a `mm` (paso de 0,02 mm). */
  gapTo(mm: number) {
    return this.run(this.dispatch({ type: 'setGap', mm: Math.round(mm * 50) / 50 }));
  }

  tiltTo(deg: number) {
    return this.run(this.dispatch({ type: 'setTilt', deg: round(deg, 0.1) }));
  }

  slabTo(f: number) {
    return this.run(this.dispatch({ type: 'setSlab', f: Math.max(0, Math.min(1, round(f, 0.01))) }));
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
    if (h === 'scope01' && part === 'vdiv1') return this.vdivStep('ch1', notch), true;
    if (h === 'scope01' && part === 'vdiv2') return this.vdivStep('ch2', notch), true;
    if (h === 'plates01' && part === 'knob') return this.gapTo(vernierF26(w) + notch * 0.02), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, trabas, contactos, selector, pinza. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'switch01':
        if (part === 'contactC') return this.send({ type: 'setSwitch', pos: 'charge' }, 'metal');
        if (part === 'contactD') return this.send({ type: 'setSwitch', pos: 'discharge' }, 'metal');
        if (part === 'lever') return this.send({ type: 'setSwitch', pos: 'open' }, 'metal');
        if (part === 'key') return this.send({ type: 'dischargeKey', on: !w.sw.key });
        break;
      case 'supply01':
        if (part === 'power') return this.send({ type: 'supplyPower', on: !w.supply.on });
        if (part === 'mode') return this.send({ type: 'setSupplyMode', mode: w.supply.mode === 'dc' ? 'square' : 'dc' });
        if (part === 'display' || part === 'body') return this.lab.camera?.eyeLevel('supply01');
        break;
      case 'scope01':
        if (part === 'run') return this.toggleScope();
        if (part === 'trig') return this.cycleTrigger();
        if (part === 'tdiv') return this.tdivStep(1);
        if (part === 'vdiv1') return this.vdivStep('ch1', 1);
        if (part === 'vdiv2') return this.vdivStep('ch2', 1);
        return this.host.onLens?.('scope01');
      case 'dmm01':
        if (part === 'dial') return this.cycleMeter();
        if (part === 'fuse') return this.send({ type: 'replaceFuse' });
        if (w.meter.mode !== 'off' && w.meter.probes !== 'none') return this.readMeter();
        return this.lab.camera?.eyeLevel('dmm01');
      case 'plates01':
        if (part === 'lock') return this.send({ type: 'lockCarriage', on: !w.plates.locked }, 'metal');
        if (part === 'pointer' || part === 'vernier') return this.readGap('inner');
        break;
      case 'battery01':
        return this.send({ type: 'connectBattery', on: !w.plates.battery }, 'clink');
      case 'elec01':
        if (part === 'zero') return this.send({ type: 'zeroElectrometer' });
        if (part === 'cal') return this.send({ type: 'calibrateElectrometer' });
        if (part === 'q') return this.readElectrometer('Q');
        if (part === 'v') return this.readElectrometer('V');
        if (part === 'plug') return this.send({ type: 'connectElectrometer', on: !w.elec.connected }, 'clink');
        if (part === 'gnd') return this.send({ type: 'groundPlates' });
        return this.host.onLens?.('elec01');
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    if (hit.id === 'supply01' && hit.part === 'volt') return 'volt';
    if (hit.id === 'supply01' && hit.part === 'freq') return 'freq';
    if (hit.id === 'scope01' && (hit.part === 'tdiv' || hit.part === 'vdiv1' || hit.part === 'vdiv2')) return hit.part;
    if (hit.id === 'plates01' && hit.part === 'knob') return 'gap';
    if (hit.id === 'plates01' && hit.part === 'movPlate') return 'tilt';
    if (hit.id === 'slab01') return 'slab';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    const p = this.view?.toBench(k.sx, k.sy, G.plates.pz0);
    k.x0 = p?.x ?? 0;
    k.y0 = p?.y ?? 0;
    if (k.kind === 'volt') k.v0 = w.supply.setV;
    if (k.kind === 'freq') k.v0 = w.supply.freqHz;
    if (k.kind === 'gap') {
      k.v0 = vernierF26(w);
      this.hintOnce('f26.hint.gap');
    }
    if (k.kind === 'tilt') k.v0 = w.plates.tiltDeg;
    if (k.kind === 'slab') k.v0 = w.plates.slabF;
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    const dy = k.sy - sy;
    switch (k.kind) {
      case 'volt':
        this.voltTo(k.v0 + dy * 0.05);
        break;
      case 'freq':
        this.freqTo(k.v0 * Math.pow(1.01, dy));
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
      case 'gap':
        // Control fino: 0,02 mm por cada 2 px.
        this.gapTo(k.v0 + dy * 0.01);
        break;
      case 'tilt':
        this.tiltTo(k.v0 + (sx - k.sx) * 0.02);
        break;
      case 'slab': {
        // La lámina entra desde el frente: arrastrarla hacia el fondo la inserta (11 cm de recorrido).
        const p = v.toBench(sx, sy, G.plates.pz0);
        this.slabTo(k.v0 + (p.y - k.y0) / 11);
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
      case 'q': return this.readElectrometer('Q'), true;
      case 'v': return this.readElectrometer('V'), true;
      case 'g': return this.readGap('inner'), true;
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

  // ─────────────── Tomar y soltar (módulos, puntas, galga, patrón) ───────────────

  grabbable(id: string): boolean {
    const o = this.obj(id);
    if (!o) return false;
    return ['resistor', 'jumper', 'capacitor', 'probes', 'scopeProbe', 'groundClip', 'feeler', 'refcap'].includes(o.kind);
  }

  /** Saca del lugar lógico lo que se toma (el dominio puede negarse: capacitor cargado, fuente aplicada…). */
  private unseat(id: string): boolean {
    const w = this.w;
    const o = this.obj(id)!;
    if (o.kind === 'resistor' || o.kind === 'jumper' || o.kind === 'capacitor') {
      const inSlot = (['rs', 'rp', 'c'] as SlotId[]).some((s) => w.slots[s] === id);
      return !inSlot || this.run(this.dispatch({ type: 'placePart', id, slot: null })).ok;
    }
    if (id === 'probes01' && w.meter.probes !== 'none') return this.run(this.dispatch({ type: 'placeProbes', at: 'none' })).ok;
    if (id in TIP_OF && w.scope[TIP_OF[id]].tip !== 'none') return this.run(this.dispatch({ type: 'setTip', ch: TIP_OF[id], at: 'none' })).ok;
    if (id === 'gnd01' && w.scope.ground !== 'none') return this.run(this.dispatch({ type: 'setGround', at: 'none' })).ok;
    if (id === 'feeler01' && w.plates.feeler) return this.run(this.dispatch({ type: 'placeFeeler', on: false })).ok;
    if (id === 'cref01' && w.elec.refOn) return this.run(this.dispatch({ type: 'placeRef', on: false })).ok;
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
      const spots: Array<[ProbeAt, number, number]> = [
        ['C', G.slots.c[0], G.slots.c[1] + 4], ['R', G.slots.rs[0], G.slots.rs[1] + 4], ['series', (G.link.x0 + G.link.x1) / 2, (G.link.y0 + G.link.y1) / 2], ['source', G.posts.S, 20.5],
      ];
      let best: string | null = null;
      let bd = 5;
      for (const [at, x, y] of spots) {
        const d = Math.hypot(p.x - x, p.y - y);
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
      const nodes = (Object.keys(G.posts) as NodeId[]).filter((n) => (o.kind === 'groundClip' ? n === 'GND' || n === 'N2' : n !== 'GND'));
      const n = nodes.find((x) => Math.abs(p.x - G.posts[x]) < 4);
      return n ? `post:${n}` : null;
    }
    if (id === 'feeler01') {
      const mx = movableFaceX(w);
      if (p.x > G.plates.fixedX - 3 && p.x < mx + 3 && p.y > G.plates.py0 - 4 && p.y < G.plates.py1 + 4) return 'plates01';
    }
    if (id === 'cref01' && Math.abs(p.x - 402) < 8 && Math.abs(p.y - 42) < 8) return 'elec01';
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
      if (h.id === 'gnd01') return void this.send({ type: 'setGround', at: at as 'GND' | 'N2' }, 'clink');
      return void this.send({ type: 'setTip', ch: TIP_OF[h.id], at: at as TipAt }, 'clink');
    }
    if (h.id === 'feeler01' && target) return void this.send({ type: 'placeFeeler', on: true }, 'clink');
    if (h.id === 'cref01' && target) return void this.send({ type: 'placeRef', on: true }, 'clink');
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
