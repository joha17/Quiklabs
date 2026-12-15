/**
 * Mundo de F30 — difracción e interferencia con rendijas. Paso fijo determinista de 0,05 s (§6); la escena solo dibuja
 * este estado y envía hechos geométricos.
 *
 * - Fuente: diodos láser rojo y verde (certificados), violeta (sin certificado: su λ verdadera se sortea) y lámpara
 *   blanca (12 longitudes de onda de igual peso). Haz gaussiano de radio w₀ con desplazamiento lateral y giro que
 *   fijan los tornillos de alineación; obturador y llave.
 * - Máscara: rendija simple de ancho variable (micrómetro con error de cero) o diapositiva con tres pares de rendijas.
 *   La iluminación gaussiana pesa cada rendija según su distancia al centro del haz.
 * - Propagación: Fraunhofer con la geometría exacta y = D tan θ y el factor cos³θ de la pantalla plana; si el número de
 *   Fresnel N_F = W²/(λD) supera el umbral, propagación de Fresnel paraxial con las integrales C(u), S(u).
 * - Detector: fotodiodo de 0,1 mm sobre una platina lateral (±40 mm) que integra la irradiancia en su abertura; luz
 *   ambiente, corriente de oscuridad, ruido y ondulación del láser; fotómetro con ganancia, cero referido a la entrada,
 *   fondo de escala y constante de tiempo. El barrido toma un punto por paso (o uno cada `slowFactor` pasos).
 * - Rasgos (mínimos y máximos) por detección de extremos con histéresis y vértice de una parábola de mínimos cuadrados.
 */
import type { F30Command, F30DispatchResult, ModuleId, PpeItem } from './commands';
import type { F30Object, F30Params, F30Setup, F30World, HolderModule, Pose, ReadingF30, ScanRun, SourceModule } from './types';
import { hashRandom } from '../core/rng';
import { bumpF30, emitF30, errF30, flagF30, gaussF30, rearmErrF30 } from './events';
import { conservedTotalsF30 } from './conservation';
import { fresnelNumber, slitIrradiance, type SlitSpec } from '../models/f30/equations';
import { uFeature } from '../models/f30/uncertainty';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF30, latchF30, rearmF30, bumpF30, flagF30, errF30 } from './events';
export { conservedTotalsF30 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const quant = quantizeReading;

/** Distancia láser → plano de las rendijas (m), para el ensanchamiento del haz. */
const LASER_TO_SLIT_M = 0.18;
/** Golpe del carro: corrimiento del cero de la platina (mm). */
const BUMP_MM = 0.3;
/** Altura de caída (cm) desde la cual un módulo se astilla. */
const DROP_CM = 3;
/** Registros guardados como máximo. */
const MAX_RUNS = 24;

/** Escenarios docentes (§10). */
export const SF30 = {
  NOMINAL: 'F30-S01_nominal_aligned',
  ZERO_OFFSET: 'F30-S02_zero_offset',
  LOW_RANGE: 'F30-S03_reduced_full_scale',
  TOLERANCE: 'F30-S04_tolerance_limit',
  LAG: 'F30-S05_sensor_lag',
  REVERSED: 'F30-S06_reversed_probe',
  MISALIGNED: 'F30-S07_misaligned_laser',
  OTHER_BATCH: 'F30-S08_other_batch',
  IDEAL: 'F30-S09_ideal',
  LOSSES: 'F30-S10_losses',
  INTERRUPTED: 'F30-S11_interrupted',
  UNCERTIFIED: 'F30-S12_uncertified',
} as const;

export interface F30WorldSpec {
  objects: F30Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF30World(spec: F30WorldSpec, seed: number, params: F30Params): F30World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F30Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const sign = (k: string) => (h(k) > 0 ? 1 : -1);
  const p: F30Params = structuredClone(params);
  const realistic = p.scientificMode === 'REALISTIC' && !has(SF30.IDEAL);
  if (has(SF30.IDEAL)) {
    p.noiseFactor = 0;
    p.laser.rippleRel = 0;
    p.meter.darkA = 0;
  }
  if (has(SF30.LOW_RANGE)) {
    p.meter.fsMv = 199.9;
    p.meter.resMv = 0.1;
  }
  if (has(SF30.LAG)) p.meter.tauS = 0.4;
  if (has(SF30.LOSSES)) p.laser.rippleRel = 0.01;
  if (has(SF30.UNCERTIFIED)) {
    p.calibration.red = 'hypothetical';
    p.calibration.green = 'hypothetical';
  }
  if (has(SF30.ZERO_OFFSET)) p.meter.darkA *= 5;
  // Desalineación inicial (sorteada): desplazamiento y giro del haz.
  const span = (k: string, a: number) => r3(sign(k) * a * (0.5 + (h(`${k}m`) + 0.5) * 0.5));
  let offsetMm = realistic ? span('off', p.misalign.offsetMm) : 0;
  let tiltMrad = realistic ? span('tilt', p.misalign.tiltMrad) : 0;
  if (has(SF30.NOMINAL) || has(SF30.IDEAL)) {
    offsetMm = 0;
    tiltMrad = 0;
  }
  if (has(SF30.MISALIGNED)) {
    offsetMm = 1.6 * sign('off');
    tiltMrad = 1.4 * sign('tilt');
  }
  const spread = has(SF30.OTHER_BATCH) ? 0.04 : realistic ? 0.01 : 0;
  const pairs = p.slide.pairs.map((q, i) => ({ a: r6(q.a * (1 + 2 * spread * h(`pa${i}`))), d: r6(q.d * (1 + 2 * spread * h(`pd${i}`))) }));
  let zeroErrMm = realistic ? r4(p.slit.zeroErrMm * 2 * h('zero')) : 0;
  if (has(SF30.ZERO_OFFSET)) zeroErrMm = 0.015;
  if (has(SF30.OTHER_BATCH)) zeroErrMm = 0.012;
  const indexErrMm = has(SF30.TOLERANCE) ? 0.45 * sign('idx') : realistic ? r3(0.1 * 2 * h('idx')) : 0;
  const violetNm = r2(p.laser.lambdaNm.violet + (realistic || has(SF30.UNCERTIFIED) ? 2 * p.laser.violetSpreadNm * h('violet') : 0));
  const interrupted = has(SF30.INTERRUPTED);
  const w: F30World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    source: { on: interrupted, shutterOpen: interrupted, module: 'red', offsetMm, tiltMrad, alignVersion: 1 },
    holder: { module: interrupted ? 'single' : 'none' },
    single: { place: interrupted ? 'holder' : 'case', widthMm: 0.1, zeroErrMm, chipped: false },
    double: { place: 'case', posMm: 0, indexErrMm, chipped: false, pairs },
    screen: { dCm: 200, locked: !interrupted },
    det: { yMm: 0, bumpMm: 0, reversed: has(SF30.REVERSED), connected: false },
    meter: { on: false, gainIdx: 0, zeroA: 0, zeroed: false, zeroOk: false, zeroAmbientA: 0, stepIdx: 2, rangeIdx: 2, slow: false, outMv: 0, darkA: realistic || has(SF30.ZERO_OFFSET) ? p.meter.darkA : 0 },
    lights: { on: true, residual: has(SF30.LOSSES) ? 0.15 : 0 },
    violetNm,
    scanning: null, runs: {}, runOrder: [],
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    initialTotals: { laserMw: 0, slideMm: 0 },
  };
  if (interrupted) w.evidence.interrupted = 1;
  const t = conservedTotalsF30(w);
  w.initialTotals = { laserMw: t.laserMw, slideMm: t.slideMm };
  return w;
}

// ─────────────────────────── Óptica ───────────────────────────

/** Longitudes de onda verdaderas (m) del módulo de la fuente con su peso (suman 1). */
export function lambdasF30(w: F30World, module: SourceModule = w.source.module): Array<{ l: number; wt: number }> {
  const L = w.params.laser;
  if (module === 'white') return L.whiteNm.map((nm) => ({ l: nm * 1e-9, wt: 1 / L.whiteNm.length }));
  const nm = module === 'violet' ? w.violetNm : L.lambdaNm[module];
  return [{ l: nm * 1e-9, wt: 1 }];
}

/** Longitud de onda «representativa» del módulo (m): la del láser o el centro del espectro de la lámpara. */
export const lambdaMainF30 = (w: F30World, module: SourceModule = w.source.module) => {
  const ls = lambdasF30(w, module);
  return ls.reduce((s, x) => s + x.l * x.wt, 0);
};

/** Par de la diapositiva bajo el haz (0–2) o −1 si el haz cae entre pares. */
export function pairUnderBeamF30(w: F30World, posMm: number = w.double.posMm): number {
  const S = w.params.slide;
  for (let i = 0; i < w.double.pairs.length; i++) if (Math.abs(i * S.pitchMm - posMm) <= S.windowMm + 1e-9) return i;
  return -1;
}

/** Ancho verdadero de la rendija simple (mm). */
export const singleWidthTrueF30 = (w: F30World) => Math.max(0, w.single.widthMm + w.single.zeroErrMm) * (w.single.chipped ? 1.15 : 1);

interface Mask {
  slits: SlitSpec[];
  W: number;
  aTrue: number;
  dTrue: number;
  pair: number;
}

/** Máscara en el portamuestras (en m) con el peso gaussiano de la iluminación; null si la ranura está vacía. */
export function maskF30(w: F30World): Mask | null {
  const b = w.source.offsetMm / 1000;
  const wb = w.params.laser.w0Mm / 1000;
  const amp = (c: number) => Math.exp(-((c - b) ** 2) / (wb * wb));
  if (w.holder.module === 'single') {
    const a = singleWidthTrueF30(w) / 1000;
    const k = w.single.chipped ? 0.7 : 1;
    return { slits: [{ c: 0, a, A: amp(0) * k }], W: a, aTrue: a, dTrue: 0, pair: -1 };
  }
  if (w.holder.module === 'double') {
    const pair = pairUnderBeamF30(w);
    if (pair < 0) return { slits: [], W: 0, aTrue: 0, dTrue: 0, pair };
    const q = w.double.pairs[pair];
    const cp = (pair * w.params.slide.pitchMm - w.double.posMm + w.double.indexErrMm) / 1000;
    const a = q.a / 1000;
    const d = q.d / 1000;
    const k = w.double.chipped ? 0.7 : 1;
    // Una rendija astillada deja pasar menos luz: el par queda desigual y baja la visibilidad.
    return { slits: [{ c: cp - d / 2, a, A: amp(cp - d / 2) * k }, { c: cp + d / 2, a, A: amp(cp + d / 2) }], W: d + a, aTrue: a, dTrue: d, pair };
  }
  return null;
}

const beamOn = (w: F30World) => w.source.on && w.source.shutterOpen;

/** Régimen de propagación y número de Fresnel para la máscara y λ actuales. */
export function regimeF30(w: F30World): { regime: 'FRAUNHOFER' | 'FRESNEL'; N: number } {
  const m = maskF30(w);
  if (!m || m.W <= 0) return { regime: 'FRAUNHOFER', N: 0 };
  const N = fresnelNumber(m.W, lambdaMainF30(w), w.screen.dCm / 100);
  return { regime: N >= w.params.fresnelN ? 'FRESNEL' : 'FRAUNHOFER', N: Number.isFinite(N) ? N : 0 };
}

/** Centro del patrón (o del punto del haz) sobre la pantalla (mm, marco del carril). */
export function centerMmF30(w: F30World): number {
  const D = w.screen.dCm / 100;
  return (w.holder.module === 'none' ? w.source.offsetMm : 0) + w.source.tiltMrad * D;
}

/** Irradiancia lineal sobre la pantalla (W/m, integrada en la vertical) en `yM` metros del eje del carril. */
export function lineIrradianceF30(w: F30World, yM: number): number {
  if (!beamOn(w)) return 0;
  const L = w.params.laser;
  const P = L.powerMw / 1000;
  const D = w.screen.dCm / 100;
  const w0 = L.w0Mm / 1000;
  const m = maskF30(w);
  if (!m) {
    // Sin máscara: el haz gaussiano llega ensanchado por su divergencia λ/(π w₀).
    const z = D + LASER_TO_SLIT_M;
    let s = 0;
    for (const { l, wt } of lambdasF30(w)) {
      const ws = Math.hypot(w0, (l / (Math.PI * w0)) * z);
      const yc = centerMmF30(w) / 1000;
      s += wt * ((P * Math.sqrt(2 / Math.PI)) / ws) * Math.exp((-2 * (yM - yc) ** 2) / (ws * ws));
    }
    return s;
  }
  if (!m.slits.length) return 0;
  const I0 = (P * Math.sqrt(2 / Math.PI)) / w0;
  const sinTilt = w.source.tiltMrad / 1000;
  let s = 0;
  for (const { l, wt } of lambdasF30(w)) {
    const N = fresnelNumber(m.W, l, D);
    const regime = N >= w.params.fresnelN ? 'FRESNEL' : 'FRAUNHOFER';
    s += wt * I0 * slitIrradiance(m.slits, l, D, yM, sinTilt, regime);
  }
  return s;
}

/** Potencia (W) que entra por la abertura del fotodiodo con la platina en `yMm` (lo que marca su tambor). */
export function detectorPowerF30(w: F30World, yMm: number = w.det.yMm): number {
  const ap = w.params.det.apertureMm / 1000;
  const yc = (yMm + w.det.bumpMm) / 1000;
  let s = 0;
  for (let i = 0; i < 5; i++) s += lineIrradianceF30(w, yc + ((i - 2) / 4) * ap);
  return (s / 5) * ap;
}

/** Corriente de la luz ambiente sobre el fotodiodo (A). */
export function ambientCurrentF30(w: F30World): number {
  const p = w.params;
  const E = w.lights.on ? p.ambient.onWm2 : p.ambient.offWm2 + w.lights.residual * p.ambient.onWm2;
  return E * (p.det.apertureMm / 1000) * (p.det.heightMm / 1000) * p.det.responsivity;
}

/** Corriente de entrada con signo (A): señal + ambiente + oscuridad; invertida si la sonda está al revés. */
function inputCurrent(w: F30World, sig = detectorPowerF30(w)): number {
  if (!w.det.connected) return 0;
  const I = sig * w.params.det.responsivity + ambientCurrentF30(w) + w.meter.darkA;
  return w.det.reversed ? -I : I;
}

const gainOf = (w: F30World, idx = w.meter.gainIdx) => w.params.meter.gains[idx] ?? w.params.meter.gains[0];
export const stepMmF30 = (w: F30World) => w.params.stage.steps[w.meter.stepIdx] ?? 0.1;
export const rangeMmF30 = (w: F30World) => w.params.stage.ranges[w.meter.rangeIdx] ?? 40;

/** Salida ideal del amplificador (mV, sin recorte) con la platina en su posición actual. */
function targetMv(w: F30World): number {
  if (!w.meter.on) return 0;
  return gainOf(w) * (inputCurrent(w) - w.meter.zeroA) * 1000;
}

/** Lo que muestra el fotómetro ahora (mV): salida filtrada + ruido + ondulación, recortada y cuantizada. */
function displayMv(w: F30World): { v: number; over: boolean } {
  const p = w.params;
  const sigMv = gainOf(w) * detectorPowerF30(w) * p.det.responsivity * 1000;
  const raw = w.meter.outMv + gaussF30(w) * p.meter.noiseMv * p.noiseFactor + gaussF30(w) * sigMv * p.laser.rippleRel * p.noiseFactor;
  const fs = p.meter.fsMv;
  const over = Math.abs(raw) >= fs;
  return { v: quant(clamp(raw, -fs, fs), p.meter.resMv), over };
}

// ─────────────────────────── Comandos ───────────────────────────

const BEFORE_PPE = new Set<F30Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F30Command['type']>(['acknowledge', 'teacherStop', 'inspect', 'setPose', 'setShutter', 'laserPower', 'stopScan', 'roomLights']);

export function dispatchF30(w: F30World, cmd: F30Command): F30DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  return route(w, cmd);
}

/** Barrido en curso. */
export const scanningF30 = (w: F30World): ScanRun | null => (w.scanning !== null ? w.runs[w.scanning] ?? null : null);

/** Marca el barrido en curso (una vez) y cuenta el error de técnica. */
function markRun(w: F30World, flag: string) {
  const run = scanningF30(w);
  if (!run) return;
  if (!run.flags.includes(flag)) run.flags.push(flag);
  const e = FLAG_ERR[flag];
  if (e) errF30(w, e[0], e[1], 'WARN', { run: run.id });
}

function route(w: F30World, cmd: F30Command): F30DispatchResult {
  const p = w.params;
  switch (cmd.type) {
    case 'equipPpe':
      if (!(cmd.item in w.safety.ppe)) return { ok: false, code: 'UNKNOWN' };
      w.safety.ppe[cmd.item] = !!cmd.on;
      return { ok: true };
    case 'startWork':
      return startWork(w);
    case 'inspect':
      return inspect(w, String(cmd.target));
    case 'setPose':
      return setPose(w, String(cmd.id), cmd.pose, cmd.support);
    // A — fuente
    case 'laserPower': {
      const on = !!cmd.on;
      if (on === w.source.on) return { ok: true };
      w.source.on = on;
      if (!on) markRun(w, 'SOURCE_MOVED');
      emitF30(w, on ? 'LASER_ON' : 'LASER_OFF', 'INFO');
      return { ok: true };
    }
    case 'setShutter': {
      const open = !!cmd.open;
      if (open === w.source.shutterOpen) return { ok: true };
      w.source.shutterOpen = open;
      if (!open) markRun(w, 'SOURCE_MOVED');
      emitF30(w, open ? 'SHUTTER_OPEN' : 'SHUTTER_CLOSED', 'INFO');
      return { ok: true };
    }
    case 'selectModule': {
      const m = (['red', 'green', 'violet', 'white'] as const).find((x) => x === cmd.module);
      if (!m) return { ok: false, code: 'UNKNOWN' };
      if (m === w.source.module) return { ok: true };
      w.source.module = m;
      w.configVersion++;
      markRun(w, 'SOURCE_MOVED');
      emitF30(w, 'SOURCE_MODULE', 'INFO', { module: m });
      return { ok: true };
    }
    case 'turnScrew': {
      const d = clamp(cmd.delta, -20, 20);
      if (d === 0) return { ok: true };
      if (cmd.screw === 'tilt') w.source.tiltMrad = r4(clamp(w.source.tiltMrad + d * p.misalign.screwMrad, -5, 5));
      else if (cmd.screw === 'lateral') w.source.offsetMm = r4(clamp(w.source.offsetMm + d * p.misalign.screwMm, -5, 5));
      else return { ok: false, code: 'UNKNOWN' };
      w.source.alignVersion++;
      w.configVersion++;
      markRun(w, 'SOURCE_MOVED');
      return { ok: true };
    }
    case 'readWavelength':
      return readWavelength(w);
    // B, C — módulos
    case 'insertModule':
      return insertModule(w, cmd.id);
    case 'removeModule':
      return removeModule(w, cmd.id);
    case 'dropModule':
      return dropModule(w, cmd.id, num(cmd.fromCm, 0));
    case 'setMicrometer': {
      const v = r4(clamp(cmd.mm, 0, p.slit.aMaxMm));
      if (v === w.single.widthMm) return { ok: true };
      w.single.widthMm = v;
      if (w.holder.module === 'single') {
        w.configVersion++;
        markRun(w, 'ADJUSTED');
      }
      return { ok: true };
    }
    case 'setSlide': {
      const v = r4(clamp(cmd.mm, p.slide.minMm, p.slide.maxMm));
      if (v === w.double.posMm) return { ok: true };
      w.double.posMm = v;
      if (w.holder.module === 'double') {
        w.configVersion++;
        markRun(w, 'ADJUSTED');
      }
      return { ok: true };
    }
    case 'readMicrometer':
      return readMicrometer(w);
    case 'readSlideLabel':
      return readSlideLabel(w);
    // D — pantalla, detector y carril
    case 'lockScreen': {
      const on = !!cmd.on;
      if (on === w.screen.locked) return { ok: true };
      w.screen.locked = on;
      if (!on) markRun(w, 'UNLOCKED');
      emitF30(w, on ? 'SCREEN_LOCKED' : 'SCREEN_UNLOCKED', 'INFO');
      return { ok: true };
    }
    case 'moveScreen':
      return moveScreen(w, num(cmd.dCm, w.screen.dCm), Math.abs(num(cmd.speedCmS, 10)));
    case 'flipDetector':
      w.det.reversed = !w.det.reversed;
      w.configVersion++;
      markRun(w, 'ADJUSTED');
      if (!w.det.reversed) rearmErrF30(w, 'E04');
      emitF30(w, 'DETECTOR_FLIPPED', 'INFO', { reversed: w.det.reversed ? 'sí' : 'no' });
      return { ok: true };
    case 'connectDetector': {
      const on = !!cmd.on;
      if (on === w.det.connected) return { ok: true };
      w.det.connected = on;
      w.configVersion++;
      if (!on) markRun(w, 'UNPLUGGED');
      else rearmErrF30(w, 'E02');
      emitF30(w, on ? 'DETECTOR_CONNECTED' : 'DETECTOR_DISCONNECTED', 'INFO');
      return { ok: true };
    }
    case 'moveStage':
      if (w.scanning !== null) return { ok: false, code: 'SCANNING' };
      w.det.yMm = r4(clamp(cmd.mm, -p.stage.rangeMm, p.stage.rangeMm));
      return { ok: true };
    case 'readSpot':
      return readSpot(w);
    case 'readDistance':
      return readDistance(w, cmd.from === 'carriage' ? 'carriage' : 'slit');
    // E — fotómetro
    case 'meterPower': {
      const on = !!cmd.on;
      if (on === w.meter.on) return { ok: true };
      if (!on && w.scanning !== null) stopScan(w);
      w.meter.on = on;
      w.meter.outMv = 0;
      if (!on) {
        w.meter.zeroed = false;
        w.meter.zeroOk = false;
      }
      emitF30(w, on ? 'METER_ON' : 'METER_OFF', 'INFO');
      return { ok: true };
    }
    case 'setGain': {
      const idx = Math.round(clamp(cmd.idx, 0, p.meter.gains.length - 1));
      if (idx === w.meter.gainIdx) return { ok: true };
      w.meter.gainIdx = idx;
      w.configVersion++;
      markRun(w, 'RANGE_CHANGED');
      emitF30(w, 'GAIN_SET', 'INFO', { gain: p.meter.gains[idx] });
      return { ok: true };
    }
    case 'zeroMeter':
      return zeroMeter(w);
    case 'setStep': {
      if (w.scanning !== null) return { ok: false, code: 'SCANNING' };
      w.meter.stepIdx = nearestIdx(p.stage.steps, num(cmd.mm, 0.1));
      return { ok: true };
    }
    case 'setRange': {
      if (w.scanning !== null) return { ok: false, code: 'SCANNING' };
      w.meter.rangeIdx = nearestIdx(p.stage.ranges, num(cmd.mm, 40));
      return { ok: true };
    }
    case 'setSlow':
      if (w.scanning !== null) return { ok: false, code: 'SCANNING' };
      w.meter.slow = !!cmd.on;
      return { ok: true };
    case 'startScan':
      return startScan(w);
    case 'stopScan':
      return stopScan(w);
    case 'readIntensity':
      return readIntensity(w);
    case 'readFeature':
      return readFeature(w, cmd.feature === 'min' ? 'min' : 'max', Math.round(num(cmd.order, 0)), cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    // Sala, cierre y seguridad
    case 'roomLights': {
      const on = !!cmd.on;
      if (on === w.lights.on) return { ok: true };
      w.lights.on = on;
      markRun(w, 'BACKGROUND');
      emitF30(w, on ? 'LIGHTS_ON' : 'LIGHTS_OFF', 'INFO');
      return { ok: true };
    }
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) {
        if (w.scanning !== null) stopScan(w);
        w.source.shutterOpen = false;
      }
      emitF30(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
      return { ok: true };
  }
  return { ok: false, code: 'UNKNOWN' };
}

const nearestIdx = (arr: number[], v: number) => arr.reduce((best, x, i) => (Math.abs(x - v) < Math.abs(arr[best] - v) ? i : best), 0);

// ─────────────────────────── Seguridad y reconocimiento ───────────────────────────

const PPE_ERR: Record<PpeItem, [string, string]> = {
  goggles: ['ppe_goggles', 'PPE_GOGGLES_MISSING'],
  coat: ['ppe_coat', 'PPE_COAT_MISSING'],
  shoes: ['ppe_shoes', 'PPE_SHOES_MISSING'],
  hair: ['hair_untied', 'HAIR_UNTIED'],
};

function startWork(w: F30World): F30DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF30(w, `err:${PPE_ERR[k][0]}`);
      emitF30(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF30(w, 'ppe');
  emitF30(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F30World, target: string): F30DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF30(w, `inspected:${target}`);
  const p = w.params;
  switch (o.kind) {
    case 'laser':
      emitF30(w, 'INSPECT_LASER', 'INFO', { mw: p.laser.powerMw });
      break;
    case 'holder':
      emitF30(w, 'INSPECT_HOLDER', 'INFO', { cm: p.screen.slitToIndexCm });
      break;
    case 'single':
      emitF30(w, w.single.chipped ? 'INSPECT_SLIT_CHIPPED' : 'INSPECT_SLIT', w.single.chipped ? 'WARN' : 'INFO', { mm: p.slit.resMm });
      break;
    case 'double':
      emitF30(w, w.double.chipped ? 'INSPECT_SLIDE_CHIPPED' : 'INSPECT_SLIDE', w.double.chipped ? 'WARN' : 'INFO', { mm: p.slide.pitchMm });
      break;
    case 'screen':
      if (w.det.bumpMm !== 0) {
        // Revisar el carro tras el golpe: se vuelve a asentar la platina y su cero.
        w.det.bumpMm = 0;
        w.configVersion++;
        rearmErrF30(w, 'E17');
        emitF30(w, 'STAGE_RESEATED', 'INFO');
      } else emitF30(w, 'INSPECT_SCREEN', 'INFO', { min: p.screen.dMinCm, max: p.screen.dMaxCm });
      break;
    case 'detector':
      emitF30(w, w.det.reversed ? 'INSPECT_DETECTOR_REVERSED' : 'INSPECT_DETECTOR', w.det.reversed ? 'WARN' : 'INFO', { mm: p.det.apertureMm });
      break;
    case 'meter':
      emitF30(w, 'INSPECT_METER', 'INFO', { mv: p.meter.fsMv, ms: p.meter.tauS * 1000 });
      break;
    case 'case':
      emitF30(w, 'INSPECT_CASE', 'INFO');
      break;
    case 'lights':
      emitF30(w, 'INSPECT_LIGHTS', 'INFO');
      break;
    case 'tape':
      emitF30(w, 'INSPECT_TAPE', 'INFO', { cm: p.tape.resCm });
      break;
    case 'rail':
      emitF30(w, 'INSPECT_RAIL', 'INFO', { cm: p.screen.dMaxCm });
      break;
    default:
      emitF30(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand', 'case01']);

function setPose(w: F30World, id: string, pose: Pose, support?: string): F30DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (pose.z < -0.5) {
    // Bajo la mesada: la pieza no puede atravesar el tablero (F30-E15).
    errF30(w, 'E15', 'BELOW_BENCH', 'WARN', { id });
    return { ok: false, code: 'BELOW_BENCH' };
  }
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  rearmErrF30(w, 'E15');
  return { ok: true };
}

const moduleOf = (id: ModuleId): HolderModule => (id === 'single01' ? 'single' : id === 'double01' ? 'double' : 'none');

/** Cambiar un módulo con el haz saliendo expone la mano y los ojos a reflejos (F30-E18): se rechaza y se bloquea. */
function beamExposed(w: F30World, what: string): F30DispatchResult | null {
  if (!beamOn(w)) return null;
  errF30(w, 'E18', 'BEAM_EXPOSED', 'CRITICAL', { what });
  w.safety.block = { code: 'BEAM_EXPOSED', since: w.timeS };
  return { ok: false, code: 'BEAM_OPEN' };
}

function insertModule(w: F30World, id: ModuleId): F30DispatchResult {
  const m = moduleOf(id);
  if (m === 'none') return { ok: false, code: 'NO_OBJECT' };
  if (w.scanning !== null) return { ok: false, code: 'SCANNING' };
  const st = m === 'single' ? w.single : w.double;
  if (st.place === 'holder') return { ok: true };
  if (w.holder.module !== 'none') {
    // La ranura ya tiene un módulo: forzarlo raya las dos piezas (F30-E16).
    errF30(w, 'E16', 'SLOT_OCCUPIED', 'WARN', { id });
    return { ok: false, code: 'SLOT_OCCUPIED' };
  }
  const exp = beamExposed(w, id);
  if (exp) return exp;
  st.place = 'holder';
  w.holder.module = m;
  w.configVersion++;
  rearmErrF30(w, 'E16');
  emitF30(w, 'MODULE_INSERTED', 'INFO', { id });
  return { ok: true };
}

function removeModule(w: F30World, id: ModuleId): F30DispatchResult {
  const m = moduleOf(id);
  if (m === 'none') return { ok: false, code: 'NO_OBJECT' };
  if (w.scanning !== null) return { ok: false, code: 'SCANNING' };
  const st = m === 'single' ? w.single : w.double;
  if (st.place !== 'holder') {
    st.place = 'case';
    return { ok: true };
  }
  const exp = beamExposed(w, id);
  if (exp) return exp;
  st.place = 'case';
  w.holder.module = 'none';
  w.configVersion++;
  emitF30(w, 'MODULE_REMOVED', 'INFO', { id });
  return { ok: true };
}

function dropModule(w: F30World, id: ModuleId, fromCm: number): F30DispatchResult {
  const m = moduleOf(id);
  if (m === 'none') return { ok: false, code: 'NO_OBJECT' };
  const st = m === 'single' ? w.single : w.double;
  if (st.place === 'holder') return { ok: false, code: 'IN_HOLDER' };
  st.place = 'case';
  if (fromCm > DROP_CM) {
    // Una caída de más de 3 cm astilla el borde de la rendija (F30-E13): el ancho deja de ser el del tambor o la etiqueta.
    st.chipped = true;
    errF30(w, 'E13', 'MODULE_DROPPED', 'WARN', { id, cm: r2(fromCm) });
    return { ok: true };
  }
  emitF30(w, 'MODULE_STORED', 'INFO', { id });
  return { ok: true };
}

function moveScreen(w: F30World, dCm: number, speed: number): F30DispatchResult {
  const p = w.params.screen;
  if (w.screen.locked) {
    // Empujar el carro trabado raya el carril y no lo mueve (F30-E14).
    errF30(w, 'E14', 'SCREEN_LOCKED_PUSH', 'WARN');
    return { ok: false, code: 'LOCKED' };
  }
  if (w.scanning !== null) markRun(w, 'UNLOCKED');
  let target = dCm;
  let hit = false;
  if (target < p.dMinCm) {
    // El carro llega al portamuestras (F30-E30).
    target = p.dMinCm;
    hit = true;
    errF30(w, 'E30', 'CARRIAGE_HIT_HOLDER', 'WARN');
  } else if (target > p.dMaxCm) {
    target = p.dMaxCm;
    hit = true;
  } else rearmErrF30(w, 'E30');
  if (hit && speed > p.impactCmS && w.det.bumpMm === 0) {
    // Golpe rápido contra un tope: la platina se corre en su asiento (F30-E17) hasta revisarla.
    w.det.bumpMm = BUMP_MM * (hashRandom(w.seed, `bump${w.tick}`) > 0.5 ? 1 : -1);
    errF30(w, 'E17', 'CARRIAGE_IMPACT', 'WARN', { v: r2(speed) });
  }
  const v = r2(target);
  if (v !== w.screen.dCm) {
    w.screen.dCm = v;
    w.configVersion++;
  }
  return { ok: true };
}

function zeroMeter(w: F30World): F30DispatchResult {
  if (!w.meter.on) return { ok: false, code: 'METER_OFF' };
  if (w.scanning !== null) return { ok: false, code: 'SCANNING' };
  const m = w.meter;
  m.zeroA = inputCurrent(w);
  m.zeroed = true;
  m.zeroAmbientA = ambientCurrentF30(w);
  // Un cero con el haz llegando al detector resta parte de la señal (F30-E03).
  m.zeroOk = !(beamOn(w) && w.det.connected && detectorPowerF30(w) * w.params.det.responsivity > 0.05 * Math.max(1e-12, ambientCurrentF30(w) + m.darkA));
  w.configVersion++;
  m.outMv = 0;
  if (m.zeroOk) {
    rearmErrF30(w, 'E03');
    if (!w.lights.on) flagF30(w, 'zeroDark');
  }
  emitF30(w, m.zeroOk ? 'METER_ZEROED' : 'METER_ZEROED_BEAM', m.zeroOk ? 'INFO' : 'WARN');
  return { ok: true };
}

// ─────────────────────────── Barrido ───────────────────────────

/** Configuración del ensayo (lo que el estudiante ve más la verdad para el docente). */
export function setupOfF30(w: F30World, run?: ScanRun): F30Setup {
  const m = maskF30(w);
  const rg = regimeF30(w);
  return {
    module: w.holder.module,
    source: w.source.module,
    widthMm: w.single.widthMm,
    slidePosMm: w.double.posMm,
    pair: w.holder.module === 'double' ? pairUnderBeamF30(w) : -1,
    gainIdx: w.meter.gainIdx,
    stepMm: stepMmF30(w),
    rangeMm: rangeMmF30(w),
    lights: w.lights.on,
    alignVersion: w.source.alignVersion,
    configVersion: w.configVersion,
    run: run?.id ?? -1,
    trueD: w.screen.dCm / 100,
    trueLambda: lambdaMainF30(w),
    trueA: m?.aTrue ?? 0,
    trueDsep: m?.dTrue ?? 0,
    regime: rg.regime,
    fresnelN: r6(rg.N),
    centerMm: r4(centerMmF30(w)),
  };
}

/** Banderas del montaje (al empezar un barrido o en una lectura puntual del fotómetro). */
function setupFlags(w: F30World, scan: boolean): string[] {
  const p = w.params;
  const f: string[] = [];
  if (!w.det.connected) f.push('UNPLUGGED');
  if (!w.meter.zeroed || !w.meter.zeroOk) f.push('NO_ZERO');
  if (w.det.reversed) f.push('REVERSED');
  if (!beamOn(w)) f.push('LASER_OFF');
  if (w.lights.on || (w.meter.zeroed && Math.abs(ambientCurrentF30(w) - w.meter.zeroAmbientA) > 0.2 * Math.max(1e-12, w.meter.zeroAmbientA))) f.push('BACKGROUND');
  if (w.source.module === 'white') f.push('POLYCHROMATIC');
  if (w.holder.module === 'double' && pairUnderBeamF30(w) < 0) f.push('SLIDE_BETWEEN');
  if (w.holder.module === 'single' && singleWidthTrueF30(w) <= 0) f.push('SLIT_CLOSED');
  if ((w.holder.module === 'single' && w.single.chipped) || (w.holder.module === 'double' && w.double.chipped)) f.push('DAMAGED');
  if (w.det.bumpMm !== 0) f.push('POST_IMPACT');
  if (w.holder.module !== 'none' && (Math.abs(centerMmF30(w)) > 1 || Math.abs(w.source.offsetMm) > 0.5)) f.push('OFF_AXIS');
  if (scan) {
    if (!w.screen.locked) f.push('UNLOCKED');
    const periodS = p.dtS * (w.meter.slow ? p.meter.slowFactor : 1);
    if (periodS < 3 * p.meter.tauS) f.push('LAG');
    const m = maskF30(w);
    const l = lambdaMainF30(w);
    const D = w.screen.dCm / 100;
    const spacing = m && m.dTrue > 0 ? (l * D) / m.dTrue : m && m.aTrue > 0 ? (l * D) / m.aTrue : Infinity;
    if (stepMmF30(w) / 1000 > spacing / 2) f.push('ALIASED');
  }
  return f;
}

function startScan(w: F30World): F30DispatchResult {
  const p = w.params;
  if (w.scanning !== null) return { ok: false, code: 'SCANNING' };
  if (!w.meter.on) {
    errF30(w, 'E01', 'NO_POWER', 'WARN', { inst: 'meter01' });
    return { ok: false, code: 'METER_OFF' };
  }
  if (w.holder.module === 'single' && singleWidthTrueF30(w) > 0 && w.single.widthMm < p.slit.aMinMm) {
    // Por debajo de 0,02 mm la rendija ya no es un modelo de Fraunhofer válido (bordes del orden de λ): se rechaza (F30-E23).
    errF30(w, 'E23', 'OUT_OF_MODEL', 'WARN', { mm: w.single.widthMm });
    return { ok: false, code: 'OUT_OF_MODEL' };
  }
  rearmErrF30(w, 'E23');
  if (w.runOrder.length >= MAX_RUNS) {
    const old = w.runOrder.shift()!;
    delete w.runs[old];
  }
  const id = (w.evidence.__runSeq ?? 0) + 1;
  w.evidence.__runSeq = id;
  w.trial++;
  const step = stepMmF30(w);
  const range = rangeMmF30(w);
  const total = Math.floor((2 * range) / step + 1e-9) + 1;
  const ticksPer = w.meter.slow ? p.meter.slowFactor : 1;
  const flags = setupFlags(w, true);
  const run: ScanRun = {
    id, t0: w.timeS, tEnd: -1, stepMm: step, rangeMm: range, gainIdx: w.meter.gainIdx, periodS: r4(ticksPer * p.dtS), y: [], v: [], lsbMv: p.meter.resMv,
    next: 0, total, ticksPer, wait: ticksPer, sigmaMv: p.meter.noiseMv * p.noiseFactor, fsMv: p.meter.fsMv, rippleRel: p.laser.rippleRel * p.noiseFactor, flags, trial: w.trial, setup: { ...setupOfF30(w), run: id },
  };
  w.runs[id] = run;
  w.runOrder.push(id);
  w.scanning = id;
  w.det.yMm = -range;
  for (const f of flags) if (FLAG_ERR[f]) errF30(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { run: id });
  emitF30(w, 'SCAN_STARTED', 'INFO', { run: id, n: total, mm: step });
  return { ok: true, id: String(id) };
}

function stopScan(w: F30World): F30DispatchResult {
  const run = scanningF30(w);
  if (!run) return { ok: true };
  run.tEnd = w.timeS;
  w.scanning = null;
  if (run.v.length < run.total && !run.flags.includes('PARTIAL')) run.flags.push('PARTIAL');
  emitF30(w, 'SCAN_DONE', 'INFO', { run: run.id, n: run.v.length });
  return { ok: true };
}

// ─────────────────────────── Rasgos del barrido ───────────────────────────

export interface FeatureF30 {
  kind: 'min' | 'max';
  order: number;
  y: number;
  v: number;
  clipped: boolean;
}

/** Vértice (mm) de una parábola de mínimos cuadrados sobre los puntos [i0, i1]; NaN si no hay curvatura. */
function parabolaVertex(y: number[], v: number[], i0: number, i1: number): number {
  const n = i1 - i0 + 1;
  if (n < 3) return NaN;
  const y0 = y[i0];
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0;
  for (let i = i0; i <= i1; i++) {
    const x = y[i] - y0;
    const x2 = x * x;
    s0 += 1; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2;
    t0 += v[i]; t1 += v[i] * x; t2 += v[i] * x2;
  }
  // Resolver [s4 s3 s2; s3 s2 s1; s2 s1 s0]·[a b c] = [t2 t1 t0] (Cramer).
  const det3 = (a: number[]) => a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]);
  const M = [s4, s3, s2, s3, s2, s1, s2, s1, s0];
  const dm = det3(M);
  if (Math.abs(dm) < 1e-30) return NaN;
  const A = det3([t2, s3, s2, t1, s2, s1, t0, s1, s0]) / dm;
  const B = det3([s4, t2, s2, s3, t1, s1, s2, t0, s0]) / dm;
  if (Math.abs(A) < 1e-12) return NaN;
  const xv = -B / (2 * A);
  if (xv < y[i0] - y0 || xv > y[i1] - y0) return NaN;
  return y0 + xv;
}

/** Banda de histéresis (mV) alrededor de un nivel `v`: ruido de la salida, cuantización y ondulación del láser (5σ). */
const bandOf = (run: ScanRun, v: number) => Math.max(5 * run.sigmaMv, 2 * run.lsbMv) + 5 * run.rippleRel * Math.abs(v);

/** Posición refinada de un extremo en `k`: ventana contigua dentro de la banda (mín. 3 puntos, máx. ±12). */
function refine(run: ScanRun, k: number, kind: 'min' | 'max'): { y: number; clipped: boolean } {
  const { y, v } = run;
  const ext = v[k];
  const thr = bandOf(run, ext);
  const inBand = (i: number) => (kind === 'max' ? v[i] >= ext - thr : v[i] <= ext + thr);
  let i0 = k;
  let i1 = k;
  while (i0 > 0 && k - i0 < 12 && inBand(i0 - 1)) i0--;
  while (i1 < v.length - 1 && i1 - k < 12 && inBand(i1 + 1)) i1++;
  if (i1 - i0 < 2) {
    i0 = Math.max(0, k - 1);
    i1 = Math.min(v.length - 1, k + 1);
  }
  const clipped = kind === 'max' && Math.abs(ext) >= run.fsMv - 1e-9;
  const yv = clipped ? NaN : parabolaVertex(y, v, i0, i1);
  return { y: Number.isFinite(yv) ? yv : (y[i0] + y[i1]) / 2, clipped };
}

/**
 * Mínimo por el punto medio de los cruces de un nivel L a ambos lados (interpolación lineal): cerca de un cero de
 * sinc² el perfil es simétrico y el ruido del fondo no arrastra el vértice como en una parábola casi plana.
 */
function crossMid(run: ScanRun, k: number, L: number): number {
  const { y, v } = run;
  let i0 = k;
  let i1 = k;
  while (i0 > 0 && k - i0 < 80 && v[i0 - 1] < L) i0--;
  while (i1 < v.length - 1 && i1 - k < 80 && v[i1 + 1] < L) i1++;
  if (i0 === 0 || i1 === v.length - 1 || k - i0 >= 80 || i1 - k >= 80) return NaN;
  const a = y[i0] + ((y[i0 - 1] - y[i0]) * (L - v[i0])) / (v[i0 - 1] - v[i0] || 1);
  const b = y[i1] + ((y[i1 + 1] - y[i1]) * (L - v[i1])) / (v[i1 + 1] - v[i1] || 1);
  return (a + b) / 2;
}

/** Extremos del barrido: máximo central (orden 0) y mínimos y máximos numerados hacia afuera (±1, ±2…). */
export function featuresF30(run: ScanRun): FeatureF30[] {
  const { v } = run;
  const n = v.length;
  if (n < 5) return [];
  let k0 = 0;
  for (let i = 1; i < n; i++) if (v[i] > v[k0]) k0 = i;
  const peak = v[k0];
  if (!(peak > 2 * bandOf(run, 0))) return [];
  const out: FeatureF30[] = [];
  const c = refine(run, k0, 'max');
  out.push({ kind: 'max', order: 0, y: c.y, v: peak, clipped: c.clipped });
  for (const dir of [1, -1]) {
    let seek: 'min' | 'max' = 'min';
    let ext = Infinity;
    let kx = k0;
    let nMin = 0;
    let nMax = 0;
    let lastMax = peak;
    const pending: Array<{ k: number; prev: number; next?: number; at: number }> = [];
    for (let i = k0 + dir; i >= 0 && i < n; i += dir) {
      const x = v[i];
      if (seek === 'min') {
        if (x < ext) {
          ext = x;
          kx = i;
        } else if (x > ext + bandOf(run, ext)) {
          nMin++;
          pending.push({ k: kx, prev: lastMax, at: out.length });
          out.push({ kind: 'min', order: dir * nMin, y: NaN, v: v[kx], clipped: false });
          seek = 'max';
          ext = x;
          kx = i;
        }
      } else if (x > ext) {
        ext = x;
        kx = i;
      } else if (x < ext - bandOf(run, ext)) {
        nMax++;
        lastMax = ext;
        const pm = pending[pending.length - 1];
        if (pm && pm.next === undefined) pm.next = ext;
        const r = refine(run, kx, 'max');
        out.push({ kind: 'max', order: dir * nMax, y: r.y, v: v[kx], clipped: r.clipped });
        seek = 'min';
        ext = x;
        kx = i;
      }
    }
    for (const pm of pending) {
      const vm = v[pm.k];
      const top = Math.min(pm.prev, pm.next ?? pm.prev);
      const ym = crossMid(run, pm.k, vm + Math.max(bandOf(run, vm), 0.1 * (top - vm)));
      out[pm.at].y = Number.isFinite(ym) ? ym : refine(run, pm.k, 'min').y;
    }
  }
  return out;
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF30['kind'], string> = { spot: 'S', distance: 'D', width: 'W', label: 'P', wavelength: 'L', intensity: 'I', feature: 'Y' };

function addReading(w: F30World, r: Omit<ReadingF30, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number }): ReadingF30 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF30 = { ...r, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (!Number.isFinite(reading.uncertainty)) reading.uncertainty = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const FLAG_ERR: Record<string, [string, string]> = {
  POWER_OFF: ['E01', 'NO_POWER'],
  LASER_OFF: ['E01', 'NO_POWER'],
  UNPLUGGED: ['E02', 'NO_SIGNAL'],
  NO_ZERO: ['E03', 'NOT_ZEROED'],
  REVERSED: ['E04', 'PROBE_REVERSED'],
  OVER: ['E05', 'OVER_RANGE'],
  ADJUSTED: ['E06', 'ADJUSTED_DURING_SCAN'],
  LAG: ['E06', 'ADJUSTED_DURING_SCAN'],
  UNLOCKED: ['E06', 'ADJUSTED_DURING_SCAN'],
  RANGE_CHANGED: ['E07', 'RANGE_CHANGED'],
  DAMAGED: ['E13', 'MODULE_DAMAGED'],
  POST_IMPACT: ['E17', 'READ_AFTER_IMPACT'],
  SLIT_CLOSED: ['E22', 'SLIT_CLOSED'],
  OFF_AXIS: ['E24', 'OFF_AXIS'],
  POLYCHROMATIC: ['E29', 'POLYCHROMATIC'],
  CLIPPED: ['E31', 'PEAK_CLIPPED'],
  BACKGROUND: ['E32', 'BACKGROUND_LIGHT'],
  SLIDE_BETWEEN: ['E33', 'SLIDE_BETWEEN'],
  SOURCE_MOVED: ['E34', 'SOURCE_MOVED'],
  WRONG_ORIGIN: ['E35', 'WRONG_ORIGIN'],
  ALIASED: ['E39', 'SCAN_ALIASED'],
  UNCALIBRATED: ['E40', 'UNCALIBRATED_SOURCE'],
};
export const FLAG_ERR_F30 = FLAG_ERR;

const raiseFlags = (w: F30World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF30(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF30(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

/** Posición del punto del haz (o centro del patrón) sobre la escala de la tarjeta (mm). */
function readSpot(w: F30World): F30DispatchResult {
  const p = w.params;
  if (!beamOn(w)) {
    errF30(w, 'E01', 'NO_POWER', 'WARN', { inst: 'laser01' });
    return { ok: false, code: 'NO_BEAM' };
  }
  const flags: string[] = [];
  if (w.source.module === 'white') flags.push('POLYCHROMATIC');
  if (w.holder.module === 'double' && pairUnderBeamF30(w) < 0) return { ok: false, code: 'NO_BEAM' };
  const truth = centerMmF30(w);
  const value = quant(truth + gaussF30(w) * p.spot.noiseMm * p.noiseFactor, p.spot.resMm);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'screen01');
  const r = addReading(w, {
    kind: 'spot', instrumentId: 'screen01', value, unit: 'mm', resolution: p.spot.resMm, uncertainty: p.uB.spotMm, sourceObjectIds: ['screen01', 'laser01'], qualityFlags: qf,
    trueValue: truth, target: 'spot', aux: null, setup: setupOfF30(w),
  });
  emitF30(w, 'SPOT_READ', warnIf(qf), { mm: value, cm: r2(w.screen.dCm) });
  return { ok: true, id: r.id, value };
}

function readDistance(w: F30World, from: 'slit' | 'carriage'): F30DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  let truth = w.screen.dCm;
  if (from === 'carriage') {
    // La cinta enganchada en el índice del carro del portamuestras y no en el plano de las rendijas (F30-E35).
    truth += p.screen.slitToIndexCm;
    flags.push('WRONG_ORIGIN');
  }
  if (!w.screen.locked) flags.push('UNLOCKED');
  const value = quant(truth + gaussF30(w) * p.tape.noiseCm * p.noiseFactor, p.tape.resCm);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'tape01');
  const r = addReading(w, {
    kind: 'distance', instrumentId: 'tape01', value, unit: 'cm', resolution: p.tape.resCm, uncertainty: p.uB.dCm, sourceObjectIds: ['tape01', 'screen01', 'holder01'], qualityFlags: qf,
    trueValue: w.screen.dCm, target: from, aux: null, setup: setupOfF30(w),
  });
  emitF30(w, 'DISTANCE_READ', warnIf(qf), { cm: value });
  return { ok: true, id: r.id, value };
}

function readMicrometer(w: F30World): F30DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  if (w.single.chipped) flags.push('DAMAGED');
  const value = quant(w.single.widthMm, p.slit.resMm);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'single01');
  const r = addReading(w, {
    kind: 'width', instrumentId: 'single01', value, unit: 'mm', resolution: p.slit.resMm, uncertainty: p.uB.aMm, sourceObjectIds: ['single01'], qualityFlags: qf,
    trueValue: singleWidthTrueF30(w), target: 'single', aux: null, setup: setupOfF30(w),
  });
  emitF30(w, 'WIDTH_READ', warnIf(qf), { mm: value });
  return { ok: true, id: r.id, value };
}

function readSlideLabel(w: F30World): F30DispatchResult {
  const p = w.params;
  if (w.holder.module !== 'double') return { ok: false, code: 'NO_SLIDE' };
  const pair = pairUnderBeamF30(w);
  const flags: string[] = [];
  if (pair < 0) flags.push('SLIDE_BETWEEN');
  if (w.double.chipped) flags.push('DAMAGED');
  const nominal = pair >= 0 ? p.slide.pairs[pair] : null;
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'double01');
  const r = addReading(w, {
    kind: 'label', instrumentId: 'double01', value: nominal ? nominal.d : NaN, unit: 'mm', resolution: 0.01, uncertainty: 0, sourceObjectIds: ['double01'], qualityFlags: qf,
    trueValue: pair >= 0 ? w.double.pairs[pair].d : 0, target: 'double', channel: pair >= 0 ? `P${pair + 1}` : '—', index: pair, aux: nominal ? nominal.a : null, setup: setupOfF30(w),
  });
  emitF30(w, 'LABEL_READ', warnIf(qf), { pair: pair >= 0 ? `P${pair + 1}` : '—', mm: nominal ? nominal.d : NaN });
  return { ok: true, id: r.id, value: r.value };
}

function readWavelength(w: F30World): F30DispatchResult {
  const p = w.params;
  const m = w.source.module;
  const flags: string[] = [];
  let value = NaN;
  if (m === 'white') flags.push('POLYCHROMATIC');
  else {
    value = p.laser.lambdaNm[m];
    if (m === 'violet' || p.calibration[m] !== 'verified') flags.push('UNCALIBRATED');
  }
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'laser01');
  const r = addReading(w, {
    kind: 'wavelength', instrumentId: 'laser01', value, unit: 'nm', resolution: 1, uncertainty: p.uB.lambdaNm, sourceObjectIds: ['laser01'], qualityFlags: qf,
    trueValue: lambdaMainF30(w) * 1e9, target: m, aux: null, setup: setupOfF30(w),
  });
  emitF30(w, 'WAVELENGTH_READ', warnIf(qf), { nm: value, module: m });
  return { ok: true, id: r.id, value };
}

function readIntensity(w: F30World): F30DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  let value = NaN;
  if (!w.meter.on) flags.push('POWER_OFF');
  else {
    flags.push(...setupFlags(w, false).filter((f) => f !== 'LASER_OFF' && f !== 'OFF_AXIS'));
    // Lectura tomada antes de que la salida filtrada llegue a su valor (dentro de 1 % o de dos cuentas): sensor lento.
    const tgt = targetMv(w);
    if (Math.abs(tgt - w.meter.outMv) > Math.max(2 * p.meter.resMv, 0.01 * Math.abs(tgt))) flags.push('LAG');
    const d = displayMv(w);
    value = d.v;
    if (d.over) {
      flags.push('OVER');
      value = NaN;
    }
  }
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'meter01');
  const r = addReading(w, {
    kind: 'intensity', instrumentId: 'meter01', value, unit: 'mV', resolution: p.meter.resMv, uncertainty: p.meter.resMv / Math.sqrt(12), sourceObjectIds: ['meter01', 'det01'], qualityFlags: qf,
    trueValue: targetMv(w), target: 'point', aux: r4(w.det.yMm), setup: setupOfF30(w),
  });
  emitF30(w, 'INTENSITY_READ', warnIf(qf), { mv: value });
  return { ok: true, id: r.id, value };
}

/** Posición verdadera (mm, marco de la platina) del rasgo pedido, para el docente. */
function featureTruth(run: ScanRun, kind: 'min' | 'max', order: number): number {
  const s = run.setup;
  const yc = s.centerMm;
  if (order === 0) return yc;
  const k = kind === 'min' && s.module === 'single' ? order : order;
  const X = s.module === 'double' && kind === 'max' ? s.trueDsep : s.trueA;
  if (!(X > 0)) return NaN;
  const sn = (k * s.trueLambda) / X;
  if (Math.abs(sn) >= 1) return NaN;
  return yc + s.trueD * Math.tan(Math.asin(sn)) * 1000;
}

function readFeature(w: F30World, kind: 'min' | 'max', order: number, runId?: number): F30DispatchResult {
  const p = w.params;
  const id = runId ?? w.runOrder[w.runOrder.length - 1];
  const run = id !== undefined ? w.runs[id] : undefined;
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.scanning === run.id) return { ok: false, code: 'SCANNING' };
  if (kind === 'min' && order === 0) return { ok: false, code: 'NO_FEATURE' };
  const f = featuresF30(run).find((x) => x.kind === kind && x.order === order);
  const flags = [...run.flags.filter((x) => FLAG_ERR[x] || x === 'PARTIAL')];
  if (f?.clipped) flags.push('CLIPPED');
  if (!f) flags.push('NOT_FOUND');
  const value = f ? quant(f.y, 0.01) : NaN;
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'meter01');
  const r = addReading(w, {
    kind: 'feature', instrumentId: 'meter01', value, unit: 'mm', resolution: 0.01, uncertainty: uFeature(run.stepMm, p.stage.resMm), sourceObjectIds: ['meter01', 'det01', 'screen01'], qualityFlags: qf,
    trueValue: featureTruth(run, kind, order), target: kind, channel: kind, index: order, aux: f ? f.v : null, run: run.id, setup: run.setup, configVersion: run.setup.configVersion,
  });
  emitF30(w, 'FEATURE_READ', warnIf(qf), { kind, order, mm: value, run: run.id });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F30World): F30DispatchResult {
  if (w.source.on) {
    // Cerrar el puesto con el láser encendido (F30-E19).
    errF30(w, 'E19', 'CLOSE_LASER_ON', 'CRITICAL');
    return { ok: false, code: 'LASER_ON' };
  }
  if (w.scanning !== null) return { ok: false, code: 'SCANNING' };
  if (w.single.place !== 'case' || w.double.place !== 'case') return { ok: false, code: 'MODULES_OUT' };
  if (!w.screen.locked) return { ok: false, code: 'UNLOCKED' };
  rearmErrF30(w, 'E19');
  flagF30(w, 'stationClosed');
  emitF30(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F30World): F30DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (beamOn(w)) return { ok: false, code: 'BEAM_OPEN' };
  w.safety.block = null;
  rearmErrF30(w, 'E18');
  emitF30(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

export function stepF30World(w: F30World): void {
  const p = w.params;
  const dt = p.dtS;
  w.tick++;
  const m = w.meter;
  const target = targetMv(w);
  const a = 1 - Math.exp(-dt / Math.max(1e-6, p.meter.tauS));
  m.outMv = r6(m.outMv + (target - m.outMv) * a);
  w.timeS = r6(w.timeS + dt);
  const run = scanningF30(w);
  if (run) {
    run.wait--;
    if (run.wait <= 0) {
      const d = displayMv(w);
      run.y.push(r4(w.det.yMm));
      run.v.push(d.v);
      run.next++;
      if (run.next >= run.total) stopScan(w);
      else {
        w.det.yMm = r4(-run.rangeMm + run.next * run.stepMm);
        run.wait = run.ticksPer;
      }
    }
  }
}

export function runF30For(w: F30World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF30World(w);
}

export function f30Summary(w: F30World) {
  return {
    on: w.source.on,
    shutter: w.source.shutterOpen,
    module: w.holder.module,
    D: r2(w.screen.dCm),
    y: r4(w.det.yMm),
    mv: r2(w.meter.outMv),
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

/** Lo que muestra el fotómetro ahora (para la escena; no consume el generador aleatorio). */
export const meterDisplayF30 = (w: F30World) => (w.meter.on ? quant(clamp(w.meter.outMv, -w.params.meter.fsMv, w.params.meter.fsMv), w.params.meter.resMv) : NaN);

