/**
 * Interacción de F19: gestos del ratón → comandos físicos. Trabaja en cm de la sala y nunca conoce Three.js (§14).
 *
 * - Cuerda: arrastre vertical sobre la cuerda la separa con la mano en ese punto; al soltar, queda punteada (control
 *   fino: la cuerda se separa un cuarto de lo que se mueve la mano). Clic sobre la cuerda vibrando: la apaga con la mano.
 * - Palanca del excitador: clic, pulso. Perilla del tensor: arrastre vertical o rueda cambia la tensión. Traba del
 *   poste y abrazadera/anillo del extremo: clic.
 * - Sensores: el carro se arrastra a lo largo del riel; el cabezal se gira con arrastre horizontal (desalineación); el
 *   índice sobre la regla se lee con la dirección REAL de la cámara (paralaje).
 * - Generador: encendido con clic, frecuencia y amplitud con arrastre vertical o rueda. Registrador: botones y tomas.
 * - Tubo: el altavoz se corre en su riel, la varilla del micrófono entra o sale arrastrándola, la tapa y el bloque
 *   patrón y la muestra de cuerda se llevan en la mano y se sueltan en su asiento (tubo, riel, platillo).
 * - Diapasones: clic con el mazo en uno callado lo golpea; en uno que suena, lo apaga con la mano. El jinete se corre
 *   con arrastre vertical. Calefactor: clic enciende o apaga; arrastre vertical, consigna.
 * Clic y arrastre se distinguen por un umbral de 6 px. Lo que se lleva no atraviesa los aparatos ni sale de la mesada.
 */
import { clampToBench } from '../interaction/viewport';
import type { F19Host, F19Lens } from './host';
import type { F19Lab3D } from './F19Lab3D';
import type { F19Command, F19DispatchResult } from '../../simulation/f19-world/commands';
import type { F19ObjKind, F19World, Pose, SensorId } from '../../simulation/f19-world/types';
import { GEOF19, micX, speakerFaceX } from '../../simulation/f19-world/geometry';
import { forkAmpF19, recordingF19, stringMovingF19 } from '../../simulation/f19-world/world';
import { eyePoint, homeOf, objRoom, type EyeKeyF19 } from './layout';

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
  kind: F19ObjKind;
  z: number;
  curZ: number;
  x: number;
  y: number;
  keyboard: boolean;
  from: { pose: Pose; support: string };
}

type KnobKind = 'pluck' | 'tension' | 'freq' | 'amp' | 'sensor' | 'tilt' | 'mic' | 'speaker' | 'setpoint' | 'rider';
interface Knob {
  kind: KnobKind;
  id: string;
  sx: number;
  sy: number;
  moved: boolean;
  /** Punto de agarre sobre el plano de trabajo (cm de la sala) y valor inicial. */
  x0: number;
  v0: number;
  /** Punteo: x (cm de la cuerda) y amplitud (mm) actuales. */
  px: number;
  pmm: number;
}

const CLICK_PX = 6;
const G = GEOF19;
const round = (v: number, step: number) => Math.round(v / step) * step;
const SENSOR_OF: Record<string, SensorId> = { sens1: 's1', sens2: 's2' };

export class F19Controller {
  view: ViewAdapterF | null = null;
  held: HeldF | null = null;
  hovered: string | null = null;
  hoveredPart: string | null = null;
  dockTarget: string | null = null;
  /** Compatibilidad con la vista común: F19 no deja fantasmas. */
  ghost: { id: string; x: number; y: number; z: number } | null = null;
  /** Punteo en curso (para dibujar la mano y la cuerda separada). */
  pluck: { xCm: number; mm: number } | null = null;
  /** Canal y número de pulso o máximo que se leen en la pantalla del registrador. */
  pick = { channel: 's1', n: 1 };
  private knob: Knob | null = null;
  private pointer: { x: number; y: number } | null = null;
  private downAt: { x: number; y: number; id: string; part?: string } | null = null;
  private now = 0;
  private hinted = new Set<string>();
  private lastWarn = new Map<string, number>();

  constructor(private host: F19Host, private lab: F19Lab3D) {}

  private get w(): F19World {
    return this.host.runtime.world;
  }

  private dispatch(c: F19Command): F19DispatchResult {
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
    if (!r.ok && r.code) this.warn(`f19.cmd.${r.code}`, 2);
    return r;
  }

  send(c: F19Command, sound: 'click' | 'clink' | 'metal' | null = 'click') {
    const r = this.run(this.dispatch(c));
    if (sound && r.ok) this.host.sound(sound);
    return r;
  }

  // ─────────────── Vista: dirección real del ojo ───────────────

  private cam() {
    const c = this.lab.camera?.position();
    return c ? { ...c, z: c.z + this.lab.eyeOffsetCm } : { x: G.x0 + G.len / 2, y: -200, z: 60 };
  }

  /** Paralaje (°, con signo) entre la vista y la normal de la escala, medido a lo largo del eje en que la escala crece. */
  private parallax(p: { x: number; y: number; z: number }, axis: { x: number; y: number; z: number }) {
    const c = this.cam();
    const v = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z };
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.asin(Math.max(-1, Math.min(1, (v.x * axis.x + v.y * axis.y + v.z * axis.z) / len))) * 180) / Math.PI;
  }

  /** Regla: la escala crece a lo largo de x; mirar de costado corre la lectura. */
  viewOf(target: EyeKeyF19) {
    return this.parallax(eyePoint(this.w, target), { x: 1, y: 0, z: 0 });
  }

  // ─────────────── Lecturas y botones ───────────────

  private lastRun(): number | undefined {
    const w = this.w;
    return w.runOrder[w.runOrder.length - 1];
  }

  private lens(r: F19DispatchResult, target: F19Lens) {
    if (r.ok) this.host.onLens?.(target);
    return r;
  }

  readTension() {
    return this.lens(this.send({ type: 'readTension' }), 'dyn01');
  }

  readMass() {
    return this.lens(this.send({ type: 'readMass' }), 'balance01');
  }

  readTemperature() {
    return this.lens(this.send({ type: 'readTemperature' }), 'thermo01');
  }

  readDrive() {
    return this.lens(this.send({ type: 'readDrive' }), 'generator01');
  }

  /** Regla: posición de un sensor, del extremo o de la varilla del micrófono, con la vista real. */
  readRuler(target: 's1' | 's2' | 'length' | 'mic') {
    const viewDeg = Math.round(this.viewOf(`ruler:${target}` as EyeKeyF19) * 10) / 10;
    return this.lens(this.send({ type: 'readRuler', target, viewDeg }), 'ruler');
  }

  readArrival(channel = this.pick.channel, n = this.pick.n, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readArrival', channel, n, run }), 'logger01');
  }

  readAmplitude(channel: string, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readAmplitude', channel, run }), 'logger01');
  }

  readFrequency(run = this.lastRun()) {
    return this.lens(this.send({ type: 'readFrequency', run }), 'logger01');
  }

  readEnvelope(n = this.pick.n, run = this.lastRun()) {
    return this.lens(this.send({ type: 'readEnvelope', n, run }), 'logger01');
  }

  cycleRate() {
    const rates = this.w.params.rates;
    const i = rates.indexOf(this.w.logger.rateHz);
    return this.send({ type: 'setRate', hz: rates[(i + 1) % rates.length] });
  }

  cycleRange() {
    return this.send({ type: 'setRange', idx: (this.w.logger.rangeIdx + 1) % this.w.params.sensor.ranges.length });
  }

  cycleInput() {
    const order = ['string', 'tube', 'forks'] as const;
    return this.send({ type: 'setInput', input: order[(order.indexOf(this.w.logger.input) + 1) % order.length] });
  }

  toggleRecording() {
    return this.send({ type: recordingF19(this.w) ? 'stopRecording' : 'startRecording' });
  }

  tensionTo(n: number) {
    return this.run(this.dispatch({ type: 'setTension', n: Math.max(0, Math.min(this.w.params.tensionMax, round(n, 0.1))) }));
  }

  frequencyTo(hz: number) {
    return this.run(this.dispatch({ type: 'setFrequency', hz: Math.max(1, Math.min(this.w.params.freqMax, round(hz, 0.1))) }));
  }

  ampTo(mm: number) {
    return this.run(this.dispatch({ type: 'setDriveAmp', mm: Math.max(0, Math.min(this.w.params.ampMaxMm, round(mm, 0.01))) }));
  }

  setpointTo(c: number) {
    return this.run(this.dispatch({ type: 'setSetpoint', c: round(c, 0.5) }));
  }

  riderTo(mm: number) {
    return this.run(this.dispatch({ type: 'setRider', mm: Math.max(0, Math.min(this.w.params.forks.riderMaxMm, round(mm, 0.1))) }));
  }

  /** Diapasón: callado, lo golpea con el mazo; sonando, lo apaga con la mano. */
  fork(id: 'fork1' | 'fork2') {
    const f = this.w.forks[id];
    if (forkAmpF19(this.w, f) > 0.02) return this.send({ type: 'dampFork', id }, null);
    return this.send({ type: 'strikeFork', id, strength: 1 }, 'metal');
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
      this.knob = { kind, id: hit.id, sx, sy, moved: false, x0: 0, v0: 0, px: 0, pmm: 0 };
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
    if (h === 'support01' && part === 'knob') return this.tensionTo(w.string.tension + notch * 0.5), true;
    if (h === 'generator01' && part === 'freq') return this.frequencyTo(w.exciter.freqHz + notch * 0.1), true;
    if (h === 'generator01' && part === 'amp') return this.ampTo(w.exciter.ampMm + notch * 0.01), true;
    if (h === 'heater01') return this.setpointTo(w.tube.setpointC + notch * 0.5), true;
    if (h === 'fork2' && part === 'rider') return this.riderTo(w.forks.riderMm + notch * 0.1), true;
    return false;
  }

  /** Clic (sin arrastre) sobre una parte: botones, trabas, tomas, palanca. */
  click(id: string, part?: string) {
    const w = this.w;
    switch (id) {
      case 'exciter01':
        if (part === 'lever') return this.send({ type: 'flickExciter', mm: 6 }, 'metal');
        break;
      case 'string01':
        if (stringMovingF19(w)) return this.send({ type: 'muteString' }, null);
        if (!w.string.mounted || w.string.snapped) return this.send({ type: 'mountString', on: true }, 'clink');
        break;
      case 'support01':
        if (part === 'lock' || part === 'base') return this.send({ type: 'secureSupport', on: !w.support.secured }, 'metal');
        if (part === 'clamp' || part === 'rod') return this.send({ type: 'setFarEnd', end: w.string.farEnd === 'fixed' ? 'free' : 'fixed' }, 'metal');
        if (part === 'knob') return this.lab.camera?.eyeLevel('dyn01');
        break;
      case 'dyn01':
        // Sin carga se pone a cero; con la cuerda tensa, se lee.
        if (!w.string.mounted || w.string.snapped || w.string.tension === 0) return this.send({ type: 'zeroDynamometer' });
        return this.readTension();
      case 'ruler01':
        return this.readRuler('length');
      case 'sens1':
      case 'sens2': {
        const s = SENSOR_OF[id];
        if (part === 'index') return this.readRuler(s);
        if (part === 'head' && w.gaugeIn) return this.send({ type: 'calibrateSensor', id: s });
        break;
      }
      case 'gauge01':
        if (w.gaugeIn) return this.send({ type: 'placeGauge', on: false }, 'clink');
        break;
      case 'balance01':
        if (!w.balance.sampleOn) return this.send({ type: 'tareBalance' });
        return this.readMass();
      case 'spool01':
        if (part === 'sample' && w.balance.sampleOn) return this.send({ type: 'placeSample', on: false }, 'clink');
        if (part === 'reel') return this.send({ type: 'swapString', to: w.string.type === 'A' ? 'B' : 'A' }, 'clink');
        break;
      case 'generator01':
        if (part === 'power') return this.send({ type: 'vibratorPower', on: !w.exciter.on });
        if (part === 'freq' || part === 'amp' || part === 'display') return this.readDrive();
        break;
      case 'logger01':
        if (part === 'rec') return this.toggleRecording();
        if (part === 'trig') return this.send({ type: 'setTrigger', on: !w.logger.trigger });
        if (part === 'rate') return this.cycleRate();
        if (part === 'range') return this.cycleRange();
        if (part === 'gain') return this.send({ type: 'setGain', gain: w.logger.gain === 'low' ? 'high' : 'low' });
        if (part === 'input') return this.cycleInput();
        if (part === 'zero') return this.send({ type: 'zeroSensors' });
        if (part === 'plugS1') return this.send({ type: 'connectSensor', id: 's1', on: !w.sensors.s1.connected }, 'clink');
        if (part === 'plugS2') return this.send({ type: 'connectSensor', id: 's2', on: !w.sensors.s2.connected }, 'clink');
        if (part === 'plugM1') return this.send({ type: 'connectMic', id: 'mic1', on: !w.mics.mic1.connected }, 'clink');
        if (part === 'plugM2') return this.send({ type: 'connectMic', id: 'mic2', on: !w.mics.mic2.connected }, 'clink');
        return this.host.onLens?.('logger01');
      case 'speaker01':
        return this.send({ type: 'firePulse' });
      case 'mic01':
        return this.readRuler('mic');
      case 'cap01':
        if (w.tube.capped) return this.send({ type: 'setCap', on: false }, 'clink');
        break;
      case 'thermo01':
        if (!w.thermo.connected) return this.send({ type: 'connectThermo', on: true }, 'clink');
        return this.readTemperature();
      case 'heater01':
        return this.send({ type: 'heaterPower', on: !w.tube.heaterOn });
      case 'fork1':
      case 'fork2':
        return this.fork(id);
      case 'mic02':
        return this.send({ type: 'connectMic', id: 'mic2', on: !w.mics.mic2.connected }, 'clink');
    }
    this.lab.camera?.focusObject(id, false);
  }

  private knobFor(hit: PickHitF): KnobKind | null {
    const w = this.w;
    if (hit.id === 'string01' && w.string.mounted && !w.string.snapped && !w.exciter.on) return 'pluck';
    if (hit.id === 'support01' && hit.part === 'knob') return 'tension';
    if (hit.id === 'generator01' && hit.part === 'freq') return 'freq';
    if (hit.id === 'generator01' && hit.part === 'amp') return 'amp';
    if ((hit.id === 'sens1' || hit.id === 'sens2') && hit.part === 'carriage') return 'sensor';
    if ((hit.id === 'sens1' || hit.id === 'sens2') && hit.part === 'head' && !w.gaugeIn) return 'tilt';
    if (hit.id === 'mic01' && hit.part !== 'holder') return 'mic';
    if (hit.id === 'speaker01' && hit.part === 'box') return 'speaker';
    if (hit.id === 'heater01' && hit.part === 'box') return 'setpoint';
    if (hit.id === 'fork2' && hit.part === 'rider') return 'rider';
    return null;
  }

  private startKnob(k: Knob) {
    const w = this.w;
    const p = this.view?.toBench(k.sx, k.sy, G.axisZ);
    k.x0 = p?.x ?? 0;
    if (k.kind === 'tension') k.v0 = w.string.tension;
    if (k.kind === 'freq') k.v0 = w.exciter.freqHz;
    if (k.kind === 'amp') k.v0 = w.exciter.ampMm;
    if (k.kind === 'sensor') k.v0 = w.sensors[SENSOR_OF[k.id]].xCm;
    if (k.kind === 'tilt') k.v0 = w.sensors[SENSOR_OF[k.id]].tiltDeg;
    if (k.kind === 'mic') k.v0 = w.tube.micCm;
    if (k.kind === 'speaker') k.v0 = w.tube.speakerCm;
    if (k.kind === 'setpoint') k.v0 = w.tube.setpointC;
    if (k.kind === 'rider') k.v0 = w.forks.riderMm;
    if (k.kind === 'pluck') {
      k.v0 = this.view?.toWall?.(k.sx, k.sy, G.axisY).z ?? G.axisZ;
      this.hintOnce('f19.hint.pluck');
    }
  }

  private driveKnob(k: Knob, sx: number, sy: number) {
    const v = this.view;
    if (!v) return;
    switch (k.kind) {
      case 'pluck': {
        // La mano separa la cuerda en el punto agarrado: la altura del puntero sobre el plano de la cuerda.
        // Control fino: la cuerda se separa un cuarto de lo que sube o baja la mano desde donde la tomó.
        const p = v.toWall?.(sx, sy, G.axisY) ?? { x: k.x0, z: k.v0 + (k.sy - sy) * 0.05 };
        k.px = Math.max(5, Math.min(G.len - 5, k.x0 - G.x0));
        k.pmm = Math.max(-30, Math.min(30, Math.round((p.z - k.v0) * 2.5 * 10) / 10));
        this.pluck = { xCm: k.px, mm: k.pmm };
        break;
      }
      case 'tension':
        this.tensionTo(k.v0 + (k.sy - sy) * 0.1);
        break;
      case 'freq':
        this.frequencyTo(k.v0 + (k.sy - sy) * 0.1);
        break;
      case 'amp':
        this.ampTo(k.v0 + (k.sy - sy) * 0.005);
        break;
      case 'sensor': {
        const p = v.toBench(sx, sy, G.rail.z1);
        this.run(this.dispatch({ type: 'moveSensor', id: SENSOR_OF[k.id], xCm: round(k.v0 + (p.x - k.x0), 0.1) }));
        break;
      }
      case 'tilt':
        this.run(this.dispatch({ type: 'tiltSensor', id: SENSOR_OF[k.id], deg: k.v0 + (sx - k.sx) * 0.08 }));
        break;
      case 'mic': {
        const p = v.toBench(sx, sy, G.tube.z);
        this.run(this.dispatch({ type: 'moveMic', cm: round(k.v0 + (p.x - k.x0), 0.1) }));
        break;
      }
      case 'speaker': {
        const p = v.toBench(sx, sy, G.speaker.z0);
        this.run(this.dispatch({ type: 'moveSpeaker', cm: round(k.v0 - (p.x - k.x0), 0.1) }));
        break;
      }
      case 'setpoint':
        this.setpointTo(k.v0 + (k.sy - sy) * 0.1);
        break;
      case 'rider':
        this.riderTo(k.v0 + (k.sy - sy) * 0.05);
        break;
    }
  }

  private endKnob(k: Knob) {
    if (k.kind === 'pluck') {
      this.pluck = null;
      if (Math.abs(k.pmm) >= 0.5) this.send({ type: 'pluckString', xCm: Math.round(k.px * 10) / 10, mm: k.pmm }, null);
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
      case 'p': return this.send({ type: 'flickExciter', mm: 6 }, 'metal'), true;
      case 't': return this.readTension(), true;
      case 'm': return this.readMass(), true;
      case 'a': return this.readArrival(), true;
      case 'c': return this.send({ type: 'firePulse' }), true;
      case 'r': return this.toggleRecording(), true;
      case 'g': return this.readDrive(), true;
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

  // ─────────────── Tomar y soltar (bloque patrón, muestra, tapa, mazo) ───────────────

  grabbable(id: string): boolean {
    const w = this.w;
    if (id === 'gauge01') return !stringMovingF19(w);
    if (id === 'spool01') return true;
    if (id === 'cap01') return true;
    return id === 'mallet01';
  }

  grab(id: string, keyboard = false): boolean {
    const o = this.obj(id);
    if (!o || !this.grabbable(id) || this.blocked()) return false;
    if (this.held) this.drop();
    const w = this.w;
    // Lo que estaba puesto sale de su asiento al tomarlo.
    if (id === 'gauge01' && w.gaugeIn && !this.dispatch({ type: 'placeGauge', on: false }).ok) return false;
    if (id === 'spool01' && w.balance.sampleOn && !this.dispatch({ type: 'placeSample', on: false }).ok) return false;
    if (id === 'cap01' && w.tube.capped && !this.dispatch({ type: 'setCap', on: false }).ok) return false;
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

  /** Devuelve la pieza a su lugar lógico (el dominio guarda dónde está cada cosa). */
  private release(h: HeldF) {
    this.dispatch({ type: 'setPose', id: h.id, pose: { ...homeOf(h.id), rotationRad: 0 }, support: 'bench' });
  }

  /** Lugar al que se acopla lo que se suelta en `p` (o null: vuelve a su lugar). */
  targetFor(id: string, p: { x: number; y: number; z: number }): string | null {
    if (id === 'gauge01') {
      const near = G.gauge.seats.findIndex((s) => Math.abs(p.x - (G.x0 + s)) < 8 && Math.abs(p.y - G.axisY) < 10);
      return near >= 0 ? `seat${near}` : null;
    }
    if (id === 'spool01') {
      const B = G.balance;
      if (p.x > B.x0 - 3 && p.x < B.x1 + 3 && p.y > B.y0 - 3 && p.y < B.y1 + 3) return 'balance01';
    }
    if (id === 'cap01' && Math.abs(p.x - G.tube.x1) < 10 && Math.abs(p.y - G.tube.y) < 10) return 'tube01';
    return null;
  }

  /** Destino al soltar. */
  place(h: HeldF, p: Pose) {
    const target = this.targetFor(h.id, p);
    this.release(h);
    if (h.id === 'gauge01' && target) return void this.send({ type: 'placeGauge', on: true, seat: target === 'seat1' ? 1 : 0 }, 'clink');
    if (h.id === 'spool01' && target === 'balance01') return void this.send({ type: 'placeSample', on: true }, 'clink');
    if (h.id === 'cap01' && target === 'tube01') return void this.send({ type: 'setCap', on: true }, 'clink');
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

  /** ¿Hay un movimiento o un registro en curso? (el panel lo muestra). */
  busy(): boolean {
    const w = this.w;
    return stringMovingF19(w) || w.exciter.on || !!recordingF19(w);
  }

  /** Posiciones visibles del micrófono y del altavoz (para la escena). */
  tubeMarks() {
    return { mic: micX(this.w), speaker: speakerFaceX(this.w) };
  }
}
