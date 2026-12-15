/**
 * Interacción de F29: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Fuente de rayos: clic en el interruptor la enciende o apaga; clic en el filtro cambia el color (blanco → rojo →
 *   verde → azul); clic en la nariz cambia la rendija (una o tres); arrastre del tornillo de puntería corre el haz.
 *   Tomarla con el ratón la levanta (encendida: el haz barre la sala, F29-E33).
 * - Plataforma: arrastrar el borde del disco lo gira alrededor de su eje; clic en la traba la fija o la suelta; clic
 *   sobre una marca donde el haz cruza el borde lee el ángulo con la dirección REAL de la cámara (paralaje).
 * - Elemento (espejo o bloque): se toma de la bandeja y se suelta sobre el disco; clic lo centra y alinea la cara con
 *   la línea 0° (mirado de costado queda torcido, F29-E30); arrastre horizontal lo gira sobre el disco; la perilla lo
 *   atornilla o lo suelta.
 * - Fotómetro: el cabezal se arrastra alrededor del disco; clic en el cabezal lee la potencia; botones del lector.
 * - Banco: los carros se arrastran a lo largo del riel; clic en la traba los fija; clic en el índice lee la regla con la
 *   vista real; clic en la pantalla lee la imagen; los espejos esféricos se toman del estuche y se sueltan en el aro.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F29Host, F29Lens } from './host';
import type { F29Lab3D } from './F29Lab3D';
import type { F29Command, F29DispatchResult } from '../../simulation/f29-world/commands';
import type { BeamName, CarriageId, F29ObjKind, F29World, FilterColor, Pose } from '../../simulation/f29-world/types';
import { GEOF29, carriageX, elementFrame } from '../../simulation/f29-world/geometry';
import { beamPsiF29, traceF29 } from '../../simulation/f29-world/world';
import { eyePoint, homeOf, objRoom, type EyeKeyF29 } from './layout';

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
  kind: F29ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'disc' | 'element' | 'aim' | 'detector' | 'carriage';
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
  /** Último valor pedido (giro del elemento: se manda una sola vez al soltar). */
  last: number;
}

const CLICK_PX = 6;
const G = GEOF29;
const DEG = Math.PI / 180;
const round = (v: number, step: number) => Math.round(v / step) * step;
const FILTERS: FilterColor[] = ['none', 'red', 'green', 'blue'];
const CARRIAGE_OF: Record<string, CarriageId> = { holder01: 'mirror', screen01: 'screen', objlamp01: 'object' };
const ITEM_OF: Record<string, 'mirror' | 'block'> = { mirror01: 'mirror', block01: 'block' };
const MOUNT_OF: Record<string, 'concave' | 'convex' | 'lens'> = { concave01: 'concave', convex01: 'convex', lens01: 'lens' };

export class F29Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F29 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Giro del elemento en curso (se dibuja mientras se arrastra; se manda al soltar). */
  pendingSkew: number | null = null;
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F29Host, private lab: F29Lab3D) {}

  private get w(): F29World {
    return this.host.runtime.world;
  }

  private dispatch(c: F29Command): F29DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f29.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F29Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: G.P.x, y: -60, z: 60 };
  }

  /** Paralaje (°, con signo) entre la vista y la normal de la escala, medido a lo largo del eje en que la escala crece. */
  private parallax(p: { x: number; y: number; z: number }, axis: { x: number; y: number; z: number }) {
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return Math.asin(Math.max(-1, Math.min(1, (v.x * axis.x + v.y * axis.y + v.z * axis.z) / len))) / DEG;
  }

  /** Disco: la escala crece a lo largo del borde; mirar en diagonal sobre la marca la corre (el haz va 3 mm arriba). */
  viewOfDisc(psiDeg: number) {
    const a = (Number.isFinite(psiDeg) ? psiDeg : 180) * DEG;
    const p = { x: G.P.x + G.discR * Math.cos(a), y: G.P.y + G.discR * Math.sin(a), z: G.discTop };
    return this.parallax(p, { x: -Math.sin(a), y: Math.cos(a), z: 0 });
  }

  /** Alinear la cara del elemento con la línea 0°: se mira a lo largo de la cara (de arriba, sin inclinarse de costado). */
  viewOfElement() {
    const f = elementFrame(this.w);
    return this.parallax({ x: f.C[0], y: f.C[1], z: G.discTop }, { x: f.n[0], y: f.n[1], z: 0 });
  }

  /** Regla del banco: crece a lo largo de x. */
  viewOf(target: EyeKeyF29) {
    return this.parallax(eyePoint(this.w, target), { x: 1, y: 0, z: 0 });
  }

  // ─────────────── Lecturas y botones ───────────────

  private lens(r: F29DispatchResult, target: F29Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  /** Ángulo de un haz sobre el disco (con la normal o, por error, con la superficie). */
  readAngle(beam: BeamName, ref: 'normal' | 'surface' = 'normal') {
    const viewDeg = Math.round(this.viewOfDisc(beamPsiF29(this.w, beam)) * 10) / 10;
    return this.lens(this.send({ type: 'readAngle', beam, ref, viewDeg }), 'disc');
  }

  /** Ángulo de incidencia en el que el haz refractado desaparece (bloque con la cara curva hacia la fuente). */
  readCritical() {
    const viewDeg = Math.round(this.viewOfDisc(beamPsiF29(this.w, 'incident')) * 10) / 10;
    return this.lens(this.send({ type: 'readCritical', viewDeg }), 'disc');
  }

  readIntensity() {
    return this.lens(this.send({ type: 'readIntensity' }), 'meter01');
  }

  readRail(target: CarriageId) {
    const viewDeg = Math.round(this.viewOf(`rail:${target}` as EyeKeyF29) * 10) / 10;
    return this.lens(this.send({ type: 'readRail', target, viewDeg }), 'rail');
  }

  readImage() {
    return this.lens(this.send({ type: 'readImage' }), 'screen01');
  }

  /** Centrar y alinear el elemento sobre el disco (dos ajustes seguidos, como se hace a mano). */
  centerAndAlign() {
    const r = this.send({ type: 'centerElement' }, null);
    if (!r.ok) return r;
    const viewDeg = Math.round(this.viewOfElement() * 10) / 10;
    return this.send({ type: 'alignElement', viewDeg });
  }

  cycleFilter() {
    const i = FILTERS.indexOf(this.w.lamp.filter);
    return this.send({ type: 'setFilter', filter: FILTERS[(i + 1) % FILTERS.length] });
  }

  rotateDiscTo(deg: number) {
    return this.run(this.dispatch({ type: 'rotatePlatform', deg: round(deg, 0.5) }));
  }

  aimTo(cm: number) {
    return this.run(this.dispatch({ type: 'setAim', cm: round(cm, 0.05) }));
  }

  detectorTo(deg: number) {
    return this.run(this.dispatch({ type: 'moveDetector', deg: round(deg, 0.5) }));
  }

  carriageTo(id: CarriageId, cm: number) {
    return this.run(this.dispatch({ type: 'moveCarriage', id, cm: round(cm, 0.1) }));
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
      this.knob = { kind, id: hit.id, sx, sy, moved: false, x0: 0, y0: 0, v0: 0, last: NaN };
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
    const w = this.w;
    const h = this.hovered;
    const part = this.hoveredPart;
    if (h === 'platform01' && (part === 'rim' || part === 'disc')) return this.rotateDiscTo(w.platform.angleDeg + notch * 0.5), true;
    if (h === 'detector01') return this.detectorTo(w.detector.psiDeg + notch * 0.5), true;
    if (h === 'lamp01' && part === 'screw') return this.aimTo(w.lamp.aimCm + notch * 0.05), true;
    if (h && CARRIAGE_OF[h] && part === 'carriage') return this.carriageTo(CARRIAGE_OF[h], w.bench.carriages[CARRIAGE_OF[h]].s + notch * 0.1), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, trabas, lecturas. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'lamp01':
        if (part === 'power') return this.send({ type: 'lampPower', on: !w.lamp.on });
        if (part === 'filter') return this.cycleFilter();
        if (part === 'nose') return this.send({ type: 'setSlit', slit: w.lamp.slit === 'single' ? 'multi' : 'single' });
        break;
      case 'platform01':
        if (part === 'lock') return this.send({ type: 'lockPlatform', on: !w.platform.locked }, 'metal');
        if (part === 'screw') return this.send({ type: 'screwElement', on: !w.platform.screwed }, 'metal');
        if (part?.startsWith('spot:')) {
          const beam = part.slice(5) as BeamName;
          // Con el bloque al revés y el refractado apagado, la marca del haz incidente da el ángulo crítico.
          if (beam === 'incident' && w.platform.item === 'block' && w.platform.orient === 'curved' && traceF29(w).tir) return this.readCritical();
          return this.readAngle(beam);
        }
        return this.lab.camera?.eyeLevel('disc');
      case 'mirror01':
      case 'block01':
        if (w.objects[id]?.support === 'platform01') return this.centerAndAlign();
        break;
      case 'detector01':
        if (part === 'head') return this.readIntensity();
        break;
      case 'meter01':
        if (part === 'power') return this.send({ type: 'detectorPower', on: !w.detector.on });
        if (part === 'zero') return this.send({ type: 'zeroDetector' });
        if (part === 'range') return this.send({ type: 'setRange', range: w.detector.range === 'high' ? 'low' : 'high' });
        if (part === 'plug') return this.send({ type: 'connectDetector', on: !w.detector.connected }, 'clink');
        return this.readIntensity();
      case 'holder01':
      case 'screen01':
      case 'objlamp01': {
        const c = CARRIAGE_OF[id];
        if (part === 'clamp') return this.send({ type: 'clampCarriage', id: c, on: !w.bench.carriages[c].clamped }, 'metal');
        if (part === 'index') return this.readRail(c);
        if (id === 'holder01' && part === 'aperture') return this.send({ type: 'setAperture', size: w.bench.aperture === 'large' ? 'small' : 'large' });
        if (id === 'screen01' && part === 'plate') return this.readImage();
        if (id === 'objlamp01' && part === 'power') return this.send({ type: 'objectLamp', on: !w.bench.objLampOn });
        break;
      }
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    const w = this.w;
    if (hit.id === 'platform01' && (hit.part === 'rim' || hit.part === 'disc' || hit.part === 'base')) return 'disc';
    if (ITEM_OF[hit.id] && w.objects[hit.id]?.support === 'platform01' && !w.platform.screwed) return 'element';
    if (hit.id === 'lamp01' && hit.part === 'screw') return 'aim';
    if (hit.id === 'detector01') return 'detector';
    if (CARRIAGE_OF[hit.id] && hit.part === 'carriage') return 'carriage';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    const p = this.view?.toBench(k.sx, k.sy, k.kind === 'carriage' ? G.carriage.h1 : G.discTop) ?? { x: 0, y: 0 };
    k.x0 = p.x;
    k.y0 = p.y;
    if (k.kind === 'disc') {
      k.v0 = w.platform.angleDeg;
      this.hintOnce('f29.hint.rotateDisc');
    }
    if (k.kind === 'element') k.v0 = w.platform.skewDeg;
    if (k.kind === 'aim') k.v0 = w.lamp.aimCm;
    if (k.kind === 'detector') k.v0 = w.detector.psiDeg;
    if (k.kind === 'carriage') k.v0 = w.bench.carriages[CARRIAGE_OF[k.id]].s;
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'disc': {
        // El disco gira lo mismo que el ángulo barrido por el puntero alrededor de su eje.
        const p = v.toBench(sx, sy, G.discTop);
        const a0 = Math.atan2(k.y0 - G.P.y, k.x0 - G.P.x);
        const a1 = Math.atan2(p.y - G.P.y, p.x - G.P.x);
        let d = (a1 - a0) / DEG;
        d = ((d + 540) % 360) - 180;
        this.rotateDiscTo(k.v0 + d);
        break;
      }
      case 'element':
        // Arrastre horizontal: el elemento gira sobre el disco (0,1° por píxel); se aplica al soltar.
        k.last = Math.max(-20, Math.min(20, round(k.v0 + (sx - k.sx) * 0.1, 0.1)));
        this.pendingSkew = k.last;
        break;
      case 'aim': {
        const p = v.toBench(sx, sy, G.discTop);
        this.aimTo(k.v0 + (p.y - k.y0) * 0.25);
        break;
      }
      case 'detector': {
        const p = v.toBench(sx, sy, G.discTop);
        this.detectorTo(Math.atan2(p.y - G.P.y, p.x - G.P.x) / DEG);
        break;
      }
      case 'carriage': {
        const p = v.toBench(sx, sy, G.carriage.h1);
        this.carriageTo(CARRIAGE_OF[k.id], k.v0 + (p.x - k.x0));
        break;
      }
    }
  }

  private endKnob(k: Knob) {
    if (k.kind === 'element') {
      this.pendingSkew = null;
      if (Number.isFinite(k.last) && k.last !== k.v0) this.send({ type: 'rotateElement', deg: k.last }, null);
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
      case 'l': return this.send({ type: 'lampPower', on: !w.lamp.on }), true;
      case 'i': return this.readAngle('incident'), true;
      case 'r': return this.readAngle('reflected'), true;
      case 't': return this.readAngle('refracted'), true;
      case 'c': return this.readCritical(), true;
      case 'p': return this.readIntensity(), true;
      case 'f': return w.platform.item === 'block' ? (this.send({ type: 'flipBlock' }), true) : false;
      case '+': return this.rotateDiscTo(w.platform.angleDeg + (shift ? 5 : 1)), true;
      case '-': return this.rotateDiscTo(w.platform.angleDeg - (shift ? 5 : 1)), true;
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

  // ─────────────── Tomar y soltar (fuente, espejo, bloque, espejos esféricos, lente) ───────────────

  grabbable(id: string): boolean {
    const o = this.obj(id);
    if (!o || !o.movable) return false;
    return id === 'lamp01' || !!ITEM_OF[id] || !!MOUNT_OF[id];
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    const w = this.w;
    // Lo que estaba puesto sale de su asiento al tomarlo (atornillado, no sale: F29-E39).
    if (ITEM_OF[id] && o.support === 'platform01' && !this.run(this.dispatch({ type: 'placeElement', item: ITEM_OF[id], on: false })).ok) return false;
    if ((id === 'concave01' || id === 'convex01') && o.support === 'holder01' && !this.run(this.dispatch({ type: 'mountMirror', which: 'none' })).ok) return false;
    const start = objRoom(w, id);
    const from = { pose: { ...o.pose }, support: o.support };
    const r = this.dispatch({ type: 'setPose', id, pose: { x: start.x, y: start.y, z: start.z, rotationRad: 0 }, support: 'hand' });
    if (!r.ok) return !!this.run(r) && false;
    // La fuente se levanta lo justo para correrla; un elemento óptico se lleva sobre los aparatos.
    this.held = { id, kind: o.kind, z: id === 'lamp01' ? 6 : Math.max(start.z, 6) + 8, curZ: start.z, x: start.x, y: start.y, keyboard, from };
    if (id === 'lamp01' && w.lamp.on) this.hintOnce('f29.hint.lampLift', 'warn');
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

  /** Devuelve la pieza a su lugar lógico (bandeja, estuche o su sitio en la mesada). Bajarla no la daña. */
  private release(h: HeldF) {
    const home = homeOf(h.id);
    this.dispatch({ type: 'setPose', id: h.id, pose: { x: home.x, y: home.y, z: Math.min(home.z, 1.5), rotationRad: 0 }, support: 'bench' });
  }

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve a su lugar). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    if (ITEM_OF[id] && Math.hypot(p.x - G.P.x, p.y - G.P.y) < G.discVisR + 2) return 'platform01';
    if (MOUNT_OF[id]) {
      const xm = carriageX(this.w.bench.carriages.mirror.s);
      if (Math.abs(p.x - xm) < 8 && Math.abs(p.y - G.bench.axisY) < 10) return 'holder01';
    }
    return null;
  }

  /** Destino al soltar. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (ITEM_OF[h.id] && target === 'platform01') {
      const r = this.send({ type: 'placeElement', item: ITEM_OF[h.id], on: true }, 'clink');
      if (r.ok) this.hintOnce('f29.hint.screw');
      return;
    }
    if (MOUNT_OF[h.id] && target === 'holder01') return void this.send({ type: 'mountMirror', which: MOUNT_OF[h.id] }, 'clink');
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

  /** ¿Hay algo encendido? (el panel lo muestra). */
  busy(): boolean {
    const w = this.w;
    return w.lamp.on || w.bench.objLampOn;
  }
}
