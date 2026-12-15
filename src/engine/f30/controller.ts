/**
 * Interacción de F30: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Láser: clic en la llave lo enciende o apaga; clic en el obturador lo abre o cierra; clic en la torreta cambia el
 *   módulo (rojo → verde → violeta → blanco); arrastre horizontal (o rueda) sobre un tornillo lo gira (la escena
 *   informa vueltas, nunca «alinear»). Clic en el cuerpo: lee el certificado de λ.
 * - Rendija simple: el tambor del micrómetro se gira con arrastre vertical o rueda; clic en el tambor lo lee. La placa
 *   se saca de la ranura tomándola, y se mete soltándola sobre el portamuestras.
 * - Doble rendija: la diapositiva se corre con arrastre horizontal o rueda; clic lee la etiqueta del par.
 * - Pantalla: clic en la traba; el carro se arrastra por el carril (la rapidez del arrastre llega al dominio, que
 *   decide si hubo golpe); la platina se mueve con arrastre o rueda; clic en la tarjeta lee el punto del haz.
 * - Fotómetro: botones de encendido, ganancia, cero, paso, alcance, lento, barrido y la toma del fotodiodo.
 * - Interruptor de las luces y cinta métrica (lee D desde el plano de las rendijas).
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F30Host, F30Lens } from './host';
import type { F30Lab3D } from './F30Lab3D';
import type { F30Command, F30DispatchResult, ModuleId } from '../../simulation/f30-world/commands';
import type { F30ObjKind, F30World, Pose } from '../../simulation/f30-world/types';
import { GEOF30, detX } from '../../simulation/f30-world/geometry';
import { scanningF30 } from '../../simulation/f30-world/world';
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
  kind: F30ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'lateral' | 'tilt' | 'drum' | 'slide' | 'carriage' | 'stage';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  /** Punto de agarre sobre el plano de trabajo (cm de la sala), valor inicial y último valor enviado. */
  x0: number;
  y0: number;
  v0: number;
  last: number;
  /** Instante del último paso del arrastre del carro (s) para su rapidez. */
  t0: number;
}

const CLICK_PX = 6;
const G = GEOF30;
const round = (v: number, step: number) => Math.round(v / step) * step;
const MODULES = ['red', 'green', 'violet', 'white'] as const;

export class F30Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F30 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Rasgo que se lee en la pantalla del fotómetro: 'min' o 'max' y su orden con signo. */
  pick = { feature: 'max' as 'min' | 'max', order: 1 };
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F30Host, private lab: F30Lab3D) {}

  private get w(): F30World {
    return this.host.runtime.world;
  }

  private dispatch(c: F30Command): F30DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f30.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F30Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Lecturas y botones ───────────────

  private lastRun(): number | undefined {
    const w = this.w;
    return w.runOrder[w.runOrder.length - 1];
  }

  private lens(r: F30DispatchResult, target: F30Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readSpot() {
    return this.lens(this.send({ type: 'readSpot' }), 'card');
  }

  readDistance(from: 'slit' | 'carriage' = 'slit') {
    return this.lens(this.send({ type: 'readDistance', from }), 'tape');
  }

  readMicrometer() {
    return this.lens(this.send({ type: 'readMicrometer' }), 'micrometer');
  }

  readSlideLabel() {
    return this.lens(this.send({ type: 'readSlideLabel' }), 'slide');
  }

  readWavelength() {
    return this.lens(this.send({ type: 'readWavelength' }), 'laser01');
  }

  readIntensity() {
    return this.lens(this.send({ type: 'readIntensity' }), 'meter01');
  }

  readFeature(feature = this.pick.feature, order = this.pick.order, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readFeature', feature, order, run }), 'meter01');
  }

  cycleModule() {
    const i = MODULES.indexOf(this.w.source.module);
    return this.send({ type: 'selectModule', module: MODULES[(i + 1) % MODULES.length] });
  }

  cycleStep() {
    const s = this.w.params.stage.steps;
    return this.send({ type: 'setStep', mm: s[(this.w.meter.stepIdx + 1) % s.length] });
  }

  cycleRange() {
    const s = this.w.params.stage.ranges;
    return this.send({ type: 'setRange', mm: s[(this.w.meter.rangeIdx + 1) % s.length] });
  }

  gainBy(d: 1 | -1) {
    return this.send({ type: 'setGain', idx: this.w.meter.gainIdx + d });
  }

  toggleScan() {
    return this.send({ type: scanningF30(this.w) ? 'stopScan' : 'startScan' });
  }

  micrometerTo(mm: number) {
    return this.run(this.dispatch({ type: 'setMicrometer', mm: Math.max(0, Math.min(this.w.params.slit.aMaxMm, round(mm, 0.001))) }));
  }

  slideTo(mm: number) {
    return this.run(this.dispatch({ type: 'setSlide', mm: round(mm, 0.01) }));
  }

  stageTo(mm: number) {
    const R = this.w.params.stage.rangeMm;
    return this.run(this.dispatch({ type: 'moveStage', mm: Math.max(-R, Math.min(R, round(mm, 0.01))) }));
  }

  screenTo(dCm: number, speedCmS = 10) {
    return this.run(this.dispatch({ type: 'moveScreen', dCm: round(dCm, 0.1), speedCmS: Math.round(speedCmS * 10) / 10 }));
  }

  screw(screw: 'lateral' | 'tilt', turns: number) {
    return this.run(this.dispatch({ type: 'turnScrew', screw, delta: Math.round(turns * 100) / 100 }));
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
      this.knob = { kind, id: hit.id, sx, sy, moved: false, x0: 0, y0: 0, v0: 0, last: NaN, t0: this.now };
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
    if (h === 'laser01' && part === 'lateralScrew') return this.screw('lateral', notch * 0.5), true;
    if (h === 'laser01' && part === 'tiltScrew') return this.screw('tilt', notch * 0.5), true;
    if (h === 'single01' && part === 'drum') return this.micrometerTo(w.single.widthMm + notch * 0.005), true;
    if (h === 'double01') return this.slideTo(w.double.posMm + notch * 0.5), true;
    if (h === 'screen01' && part === 'stage') return this.stageTo(w.det.yMm + notch * 0.5), true;
    if (h === 'screen01' && part === 'carriage' && !w.screen.locked) return this.screenTo(w.screen.dCm + notch, 5), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: llave, obturador, torreta, traba, botones, tomas. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'laser01':
        if (part === 'key') return this.send({ type: 'laserPower', on: !w.source.on }, 'metal');
        if (part === 'shutter') return this.send({ type: 'setShutter', open: !w.source.shutterOpen }, 'clink');
        if (part === 'turret') return this.cycleModule();
        if (part === 'lateralScrew' || part === 'tiltScrew') return this.hintOnce('f30.hint.screw');
        return this.readWavelength();
      case 'single01':
        if (w.single.place === 'holder' && part === 'drum') return this.readMicrometer();
        if (w.single.place !== 'holder') return this.send({ type: 'insertModule', id: 'single01' }, 'clink');
        break;
      case 'double01':
        if (w.double.place === 'holder') return this.readSlideLabel();
        return this.send({ type: 'insertModule', id: 'double01' }, 'clink');
      case 'screen01':
        if (part === 'lock') return this.send({ type: 'lockScreen', on: !w.screen.locked }, 'metal');
        if (part === 'card' || part === 'cardPost') return this.readSpot();
        if (part === 'stage') return this.readIntensity();
        break;
      case 'det01':
        return this.readIntensity();
      case 'meter01':
        if (part === 'power') return this.send({ type: 'meterPower', on: !w.meter.on });
        if (part === 'gainUp') return this.gainBy(1);
        if (part === 'gainDown') return this.gainBy(-1);
        if (part === 'zero') return this.send({ type: 'zeroMeter' });
        if (part === 'step') return this.cycleStep();
        if (part === 'range') return this.cycleRange();
        if (part === 'slow') return this.send({ type: 'setSlow', on: !w.meter.slow });
        if (part === 'scan') return this.toggleScan();
        if (part === 'plug') return this.send({ type: 'connectDetector', on: !w.det.connected }, 'clink');
        return this.host.onLens?.('meter01');
      case 'lights01':
        return this.send({ type: 'roomLights', on: !w.lights.on }, 'click');
      case 'tape01':
        return this.readDistance('slit');
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    const w = this.w;
    if (hit.id === 'laser01' && hit.part === 'lateralScrew') return 'lateral';
    if (hit.id === 'laser01' && hit.part === 'tiltScrew') return 'tilt';
    if (hit.id === 'single01' && hit.part === 'drum' && w.single.place === 'holder') return 'drum';
    if (hit.id === 'double01' && w.double.place === 'holder') return 'slide';
    if (hit.id === 'screen01' && hit.part === 'carriage') return 'carriage';
    if (hit.id === 'screen01' && hit.part === 'stage') return 'stage';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    const p = this.view?.toBench(k.sx, k.sy, G.axisZ);
    k.x0 = p?.x ?? 0;
    k.y0 = p?.y ?? 0;
    // La rapidez del carro se mide desde el instante en que se apretó: el umbral del clic no cuenta como un tirón.
    if (k.kind === 'drum') k.v0 = w.single.widthMm;
    if (k.kind === 'slide') k.v0 = w.double.posMm;
    if (k.kind === 'stage') k.v0 = w.det.yMm;
    if (k.kind === 'carriage') {
      k.v0 = w.screen.dCm;
      if (w.screen.locked) this.hintOnce('f30.hint.locked', 'warn');
    }
    k.last = k.v0;
    if (k.kind === 'lateral' || k.kind === 'tilt') this.hintOnce('f30.hint.screw');
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'lateral':
      case 'tilt': {
        // Tornillo: 0,02 vueltas por píxel de arrastre horizontal; la escena informa el giro, el dominio corre el haz.
        const turns = (sx - k.sx) * 0.02;
        const d = turns - (Number.isFinite(k.last) ? k.last - k.v0 : 0);
        if (Math.abs(d) >= 0.05) {
          this.screw(k.kind, d);
          k.last = k.v0 + turns;
        }
        break;
      }
      case 'drum':
        this.micrometerTo(k.v0 + (k.sy - sy) * 0.001);
        break;
      case 'slide': {
        const p = v.toBench(sx, sy, G.axisZ);
        // La diapositiva corre en y: hacia el fondo, el par siguiente queda bajo el haz.
        this.slideTo(k.v0 + (k.y0 - p.y) * 10);
        break;
      }
      case 'stage': {
        const p = v.toBench(sx, sy, G.screen.stageH);
        this.stageTo(k.v0 + (p.y - k.y0) * 10);
        break;
      }
      case 'carriage': {
        if (this.w.screen.locked) return;
        const p = v.toBench(sx, sy, G.rail.h);
        const target = k.v0 + (p.x - k.x0);
        const dt = Math.max(1 / 120, this.now - k.t0);
        const speed = Math.abs(target - k.last) / dt;
        if (Math.abs(target - k.last) >= 0.1) {
          this.screenTo(target, speed);
          k.last = target;
          k.t0 = this.now;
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
      const d = { ArrowLeft: [-step / 2, 0], ArrowRight: [step / 2, 0], ArrowUp: [0, step / 2], ArrowDown: [0, -step / 2] }[key];
      if (d) {
        h.x += d[0];
        h.y += d[1];
        return true;
      }
      return false;
    }
    switch (k) {
      case 'o': return this.send({ type: 'setShutter', open: !this.w.source.shutterOpen }, 'clink'), true;
      case 's': return this.readSpot(), true;
      case 'd': return this.readDistance(), true;
      case 'i': return this.readIntensity(), true;
      case 'r': return this.toggleScan(), true;
      case 'f': return this.readFeature(), true;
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

  // ─────────────── Tomar y soltar (módulos de rendijas) ───────────────

  grabbable(id: string): boolean {
    return id === 'single01' || id === 'double01';
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    const w = this.w;
    // El módulo puesto sale de la ranura al tomarlo (el dominio exige el obturador cerrado).
    const st = id === 'single01' ? w.single : w.double;
    if (st.place === 'holder' && !this.run(this.dispatch({ type: 'removeModule', id: id as ModuleId })).ok) return false;
    const start = objRoom(this.w, id);
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: 0 }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    this.held = { id, kind: o.kind, z: Math.max(start.z, 6) + 8, curZ: start.z, x: start.x, y: start.y, keyboard, from };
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
  }

  /** Devuelve el módulo al estuche (el dominio guarda dónde está cada cosa). */
  private release(h: HeldF) {
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support: 'case01' });
  }

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve al estuche). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    if (!this.grabbable(id)) return null;
    if (Math.abs(p.x - G.slitX) < 10 && Math.abs(p.y - G.axisY) < 12) return 'holder01';
    return null;
  }

  /** Destino al soltar: la ranura del portamuestras o el estuche (la altura de la mano nunca decide un error). */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (target === 'holder01') return void this.send({ type: 'insertModule', id: h.id as ModuleId }, 'clink');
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

  /** ¿Hay un barrido en curso? (el panel lo muestra). */
  busy(): boolean {
    return !!scanningF30(this.w);
  }

  /** x de la sala del plano del detector (para la escena). */
  detectorX() {
    return detX(this.w);
  }
}
