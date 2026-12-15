/**
 * Mundo de F29 — reflexión, refracción y espejos esféricos. Paso fijo determinista (§6); la escena solo dibuja este
 * estado y envía hechos geométricos.
 *
 * - Mesa de rayos: el trazador 2D (`optics.ts`) sigue el haz desde la rendija por las interfaces REALES del elemento
 *   montado (espejo plano con respaldo opaco, bloque semicircular con su cara plana y su arco), con Snell, Fresnel,
 *   reflexión total interna y absorción. El transportador lee la dirección de cada haz donde cruza el borde del disco,
 *   respecto de la línea 0° del disco; el fotómetro suma la potencia que entra por su ventana.
 * - Banco de espejos: trazado meridional exacto sobre la esfera desde la punta de la flecha; la imagen aparece en la
 *   media pantalla con su desenfoque y el diafragma grande deja ver la aberración esférica.
 * - Instrumentos con su propia historia: cero del fotómetro por rango, luz ambiente, saturación, asentamiento; disco con
 *   resolución de 0,5° y paralaje; regla del banco con paralaje.
 */
import type { F29Command, F29DispatchResult, PpeItem } from './commands';
import type { BeamName, CarriageId, F29Object, F29Params, F29Setup, F29World, FilterColor, Pose, ReadingF29 } from './types';
import { hashRandom } from '../core/rng';
import { bumpF29, emitF29, errF29, flagF29, gaussF29, rearmErrF29 } from './events';
import { conservedTotalsF29, piecesF29, powerResidualF29 } from './conservation';
import { GEOF29, detectorXY, discNormal, elementFrame } from './geometry';
import { angDiff, benchImage, bestFocus, blockIndex, detectorBeamPower, discAngleOf, mountedRadius, pickBeam, traceRayTable, type TraceResult } from './optics';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF29, latchF29, rearmF29, bumpF29, flagF29, errF29 } from './events';
export { conservedTotalsF29, piecesF29, powerResidualF29 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const G = GEOF29;
const quant = quantizeReading;

/** Tolerancias de montaje: corrimiento del centro (cm), giro del elemento (°), puntería (cm). */
export const TOL_F29 = { offCm: 0.2, skewDeg: 0.5, aimCm: 0.2 };
/** Recorrido máximo de un carro sin golpe (cm) y del tornillo de puntería (cm). */
const SLAM_CM = 25;
const AIM_MAX = 2;
/** Corrimiento del disco cuando se ajusta el elemento con la traba suelta (°, F29-E44). */
const DRIFT_DEG = 1.5;

/** Escenarios docentes (§10). */
export const SF29 = {
  NOMINAL: 'F29-S01_nominal',
  ZERO_OFFSET: 'F29-S02_detector_offset',
  REDUCED_RANGE: 'F29-S03_reduced_range',
  TOLERANCE: 'F29-S04_tolerance_limit',
  DELAY: 'F29-S05_detector_delay',
  INVERTED: 'F29-S06_detector_inverted',
  MISALIGNED: 'F29-S07_initial_misalignment',
  ACRYLIC: 'F29-S08_acrylic_block',
  IDEAL: 'F29-S09_ideal',
  LOSSES: 'F29-S10_losses',
  RESUME: 'F29-S11_interrupted',
  UNCERTIFIED: 'F29-S12_uncertified_detector',
} as const;

export interface F29WorldSpec {
  objects: F29Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF29World(spec: F29WorldSpec, seed: number, params: F29Params): F29World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F29Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const p: F29Params = structuredClone(params);
  if (has(SF29.IDEAL)) {
    p.scientificMode = 'CURRICULAR';
    p.noiseFactor = 0;
    p.block.alpha = 0;
    p.planeMirror.refl = 1;
    p.detector.ambient = 0;
    p.detector.offsetHigh = 0;
    p.detector.offsetLow = 0;
  }
  if (has(SF29.LOSSES)) {
    p.planeMirror.refl = 0.85;
    p.block.alpha = 0.03;
  }
  if (has(SF29.ZERO_OFFSET)) {
    p.detector.offsetHigh = 60;
    p.detector.offsetLow = 8;
  }
  if (has(SF29.DELAY)) p.detector.settleS = 3;
  if (has(SF29.UNCERTIFIED)) p.calibration = { ...p.calibration, detector: 'pending' };
  if (has(SF29.ACRYLIC)) {
    p.block.A = r6(1.492 - p.block.B / (p.lamp.lambda.green / 1000) ** 2);
    p.block.material = 'acrylic';
  }
  const realistic = p.scientificMode === 'REALISTIC';
  const truth = {
    blockA: realistic ? r6(p.block.A + 2 * p.block.spread * h('nA')) : p.block.A,
    Rconcave: realistic ? r4(p.bench.Rconcave * (1 + 2 * p.bench.spread * h('Rcc'))) : p.bench.Rconcave,
    Rconvex: realistic ? r4(p.bench.Rconvex * (1 + 2 * p.bench.spread * h('Rcx'))) : p.bench.Rconvex,
    mirrorRefl: p.planeMirror.refl,
  };
  const mis = has(SF29.MISALIGNED);
  const w: F29World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    lamp: { on: false, slit: 'single', filter: 'green', aimCm: mis ? 0.6 : realistic ? r2(0.3 * Math.sign(h('aim') || 1)) : 0, interlocked: false },
    platform: { angleDeg: 0, locked: false, settleUntil: 0, item: 'none', orient: 'flat', screwed: false, skewDeg: 0, offT: 0, offN: 0 },
    detector: {
      on: false, connected: false, psiDeg: 0, reversed: has(SF29.INVERTED), range: has(SF29.REDUCED_RANGE) ? 'low' : 'high', zeroedRange: null, zeroBias: 0,
      offsetHigh: realistic ? r2(p.detector.offsetHigh * (0.6 + 0.8 * (h('oh') + 0.5))) : p.detector.offsetHigh,
      offsetLow: realistic ? r2(p.detector.offsetLow * (0.6 + 0.8 * (h('ol') + 0.5))) : p.detector.offsetLow,
      settleUntil: 0,
    },
    bench: {
      carriages: { mirror: { s: 10, clamped: false }, screen: { s: 120, clamped: false }, object: { s: 170, clamped: false } },
      mounted: 'none', aperture: has(SF29.IDEAL) ? 'small' : 'large', objLampOn: false, vibUntil: 0, settleUntil: 0,
    },
    damaged: {},
    truth,
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    power: { input: 0, out: 0, absorbed: 0, blocked: 0, dropped: 0 },
    initialTotals: { pieces: 0 },
  };
  w.initialTotals = { pieces: piecesF29(w) };
  return w;
}

// ─────────────────────────── Consultas ───────────────────────────

/** Trazado de la mesa de rayos con el estado actual (puro). */
export const traceF29 = (w: F29World): TraceResult => traceRayTable(w);

/** Índice verdadero del bloque para el filtro puesto (verde si es luz blanca). */
export const trueIndexF29 = (w: F29World, filter: FilterColor = w.lamp.filter) => blockIndex(w, filter === 'none' ? 'green' : filter);

/** Ángulo crítico verdadero (°) del bloque para el filtro puesto. */
export const criticalTrueF29 = (w: F29World, filter: FilterColor = w.lamp.filter) => Math.asin(1 / trueIndexF29(w, filter)) / DEG;

/** Focal verdadera del espejo montado (cm; negativa en el convexo) o NaN. */
export const trueFocalF29 = (w: F29World) => mountedRadius(w) / 2;

/** Polo del espejo montado sobre la regla (cm). */
export const poleSF29 = (w: F29World) => w.bench.carriages.mirror.s + w.params.bench.poleOff;

/** Imagen en la pantalla y posición de mejor foco (consultas para la escena, la ruta y la demostración). */
export const benchImageF29 = (w: F29World, sScr?: number) => benchImage(w, sScr);
export const bestFocusF29 = (w: F29World) => bestFocus(w);

/** Lectura geométrica (sin ruido ni cuantizar) de un haz: ángulo con la normal del disco (°) o NaN si no está. */
export function beamAngleF29(w: F29World, beam: BeamName): number {
  const tr = traceRayTable(w);
  const b = pickBeam(w, tr, beam);
  return b ? discAngleOf(w, b.q) : NaN;
}

/** Ángulo del brazo (ψ, °) donde sale un haz o NaN. */
export function beamPsiF29(w: F29World, beam: BeamName): number {
  const tr = traceRayTable(w);
  const b = pickBeam(w, tr, beam);
  return b ? r4(b.psi) : NaN;
}

/** Potencia (µW) que llega a la ventana del fotómetro ahora (verdad, sin el instrumento). */
export const detectorPowerF29 = (w: F29World) => detectorBeamPower(w, traceRayTable(w));

const offsetOf = (w: F29World, range: 'high' | 'low') => (range === 'high' ? w.detector.offsetHigh : w.detector.offsetLow);
const rangeMax = (w: F29World) => (w.detector.range === 'high' ? w.params.detector.maxHigh : w.params.detector.maxLow);
const rangeRes = (w: F29World) => (w.detector.range === 'high' ? w.params.detector.resHigh : w.params.detector.resLow);

/** Lo que muestra el lector del fotómetro (µW, sin ruido) o NaN si está apagado o desconectado. */
export function meterDisplayF29(w: F29World, collected: number = detectorPowerF29(w)): number {
  const d = w.detector;
  if (!d.on || !d.connected) return NaN;
  const p = w.params.detector;
  let v = collected + p.ambient + offsetOf(w, d.range);
  if (d.zeroedRange) v -= p.ambient + offsetOf(w, d.zeroedRange) + d.zeroBias;
  return Math.min(rangeMax(w), v);
}

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F29Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F29Command['type']>(['acknowledge', 'teacherStop', 'inspect', 'setPose', 'lampPower', 'objectLamp']);

export function dispatchF29(w: F29World, cmd: F29Command): F29DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && (cmd.type === 'lampPower' || cmd.type === 'objectLamp') && cmd.on) return { ok: false, code: 'BLOCKED' };
  const res = route(w, cmd);
  if (res.ok) updatePower(w);
  return res;
}

function route(w: F29World, cmd: F29Command): F29DispatchResult {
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
      return setPose(w, cmd.id, cmd.pose, cmd.support);
    case 'lampPower':
      return lampPower(w, !!cmd.on);
    case 'setSlit':
      if (cmd.slit !== 'single' && cmd.slit !== 'multi') return { ok: false, code: 'UNKNOWN' };
      return lampChange(w, () => (w.lamp.slit = cmd.slit), 'slit', cmd.slit === 'multi' ? 'múltiple' : 'simple');
    case 'setFilter':
      if (!['none', 'red', 'green', 'blue'].includes(cmd.filter)) return { ok: false, code: 'UNKNOWN' };
      return lampChange(w, () => (w.lamp.filter = cmd.filter), 'filter', FILTER_ES[cmd.filter] ?? String(cmd.filter));
    case 'setAim':
      w.lamp.aimCm = r2(clamp(cmd.cm, -AIM_MAX, AIM_MAX));
      return { ok: true, value: w.lamp.aimCm };
    case 'lockPlatform':
      w.platform.locked = !!cmd.on;
      emitF29(w, cmd.on ? 'PLATFORM_LOCKED' : 'PLATFORM_UNLOCKED', 'INFO');
      return { ok: true };
    case 'rotatePlatform':
      return rotatePlatform(w, cmd.deg);
    case 'placeElement':
      return placeElement(w, cmd.item, !!cmd.on);
    case 'flipBlock':
      return flipBlock(w, cmd.orient);
    case 'centerElement':
      return adjustElement(w, 'center', () => {
        w.platform.offT = 0;
        w.platform.offN = 0;
      });
    case 'alignElement': {
      const view = clamp(cmd.viewDeg, -80, 80);
      return adjustElement(w, 'align', () => {
        // Alinear la cara con la línea 0° mirando de costado: el borde queda sobre otra marca (F29-E30).
        if (Math.abs(view) > 5) {
          errF29(w, 'E30', 'VIEW_PARALLAX', 'WARN', { inst: 'platform01' });
          w.platform.skewDeg = r2(Math.sign(view) * 1.5);
        } else w.platform.skewDeg = 0;
      });
    }
    case 'rotateElement':
      return adjustElement(w, 'rotate', () => (w.platform.skewDeg = r2(clamp(cmd.deg, -20, 20))));
    case 'screwElement':
      if (w.platform.item === 'none') return { ok: false, code: 'NO_ELEMENT' };
      w.platform.screwed = !!cmd.on;
      emitF29(w, cmd.on ? 'ELEMENT_SCREWED' : 'ELEMENT_UNSCREWED', 'INFO');
      return { ok: true };
    case 'detectorPower':
      w.detector.on = !!cmd.on;
      if (cmd.on) w.detector.settleUntil = w.timeS + w.params.detector.settleS;
      emitF29(w, cmd.on ? 'DETECTOR_ON' : 'DETECTOR_OFF', 'INFO');
      return { ok: true };
    case 'connectDetector':
      w.detector.connected = !!cmd.on;
      emitF29(w, cmd.on ? 'DETECTOR_CONNECTED' : 'DETECTOR_DISCONNECTED', 'INFO');
      return { ok: true };
    case 'zeroDetector':
      return zeroDetector(w);
    case 'setRange':
      if (cmd.range !== 'high' && cmd.range !== 'low') return { ok: false, code: 'UNKNOWN' };
      if (cmd.range !== w.detector.range) {
        w.detector.range = cmd.range;
        w.configVersion++;
        w.detector.settleUntil = w.timeS + w.params.detector.settleS;
        emitF29(w, 'RANGE_SET', 'INFO', { range: cmd.range === 'high' ? w.params.detector.maxHigh : w.params.detector.maxLow });
      }
      return { ok: true };
    case 'moveDetector':
      return moveDetector(w, cmd.deg);
    case 'flipDetector':
      w.detector.reversed = !w.detector.reversed;
      w.detector.settleUntil = w.timeS + w.params.detector.settleS;
      emitF29(w, 'DETECTOR_FLIPPED', 'INFO');
      return { ok: true };
    case 'readAngle':
      return readAngle(w, cmd.beam, cmd.ref === 'surface' ? 'surface' : 'normal', num(cmd.viewDeg));
    case 'readCritical':
      return readCritical(w, num(cmd.viewDeg));
    case 'readIntensity':
      return readIntensity(w);
    case 'mountMirror':
      return mountMirror(w, cmd.which);
    case 'setAperture':
      if (cmd.size !== 'small' && cmd.size !== 'large') return { ok: false, code: 'UNKNOWN' };
      w.bench.aperture = cmd.size;
      emitF29(w, 'APERTURE_SET', 'INFO', { size: cmd.size === 'small' ? 'pequeño' : 'grande' });
      return { ok: true };
    case 'clampCarriage': {
      const c = w.bench.carriages[cmd.id];
      if (!c) return { ok: false, code: 'UNKNOWN' };
      c.clamped = !!cmd.on;
      return { ok: true };
    }
    case 'moveCarriage':
      return moveCarriage(w, cmd.id, cmd.cm);
    case 'objectLamp':
      w.bench.objLampOn = !!cmd.on;
      emitF29(w, cmd.on ? 'OBJECT_LAMP_ON' : 'OBJECT_LAMP_OFF', 'INFO');
      return { ok: true };
    case 'readRail':
      return readRail(w, cmd.target, num(cmd.viewDeg));
    case 'readImage':
      return readImage(w);
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) {
        w.lamp.on = false;
        w.bench.objLampOn = false;
      }
      emitF29(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
      return { ok: true };
  }
  return { ok: false, code: 'UNKNOWN' };
}

// ─────────────────────────── Seguridad y reconocimiento ───────────────────────────

const PPE_ERR: Record<PpeItem, [string, string]> = {
  goggles: ['ppe_goggles', 'PPE_GOGGLES_MISSING'],
  coat: ['ppe_coat', 'PPE_COAT_MISSING'],
  shoes: ['ppe_shoes', 'PPE_SHOES_MISSING'],
  hair: ['hair_untied', 'HAIR_UNTIED'],
};

function startWork(w: F29World): F29DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF29(w, `err:${PPE_ERR[k][0]}`);
      emitF29(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF29(w, 'ppe');
  emitF29(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F29World, target: string): F29DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF29(w, `inspected:${target}`);
  const p = w.params;
  const ok = (good: boolean, a: string, b: string, params?: Record<string, number | string>) => emitF29(w, good ? a : b, good ? 'INFO' : 'WARN', params);
  switch (o.kind) {
    case 'lamp':
      emitF29(w, 'INSPECT_LAMP', 'INFO', { nm: p.lamp.lambda.green });
      break;
    case 'platform':
      emitF29(w, 'INSPECT_PLATFORM', 'INFO', { res: p.disc.resDeg });
      break;
    case 'planeMirror':
      ok(!w.damaged.mirror01, 'INSPECT_MIRROR', 'INSPECT_DAMAGED');
      break;
    case 'block':
      ok(!w.damaged.block01, 'INSPECT_BLOCK', 'INSPECT_DAMAGED', { cm: p.block.R, mat: p.block.material === 'acrylic' ? 'acrílico' : 'vidrio' });
      break;
    case 'detector':
      ok(p.calibration.detector !== 'pending', 'INSPECT_DETECTOR', 'INSPECT_UNCERTIFIED', { max: p.detector.maxHigh });
      break;
    case 'meter':
      emitF29(w, 'INSPECT_METER', 'INFO', { hi: p.detector.maxHigh, lo: p.detector.maxLow });
      break;
    case 'bench':
      emitF29(w, 'INSPECT_BENCH', 'INFO', { cm: G.bench.len, off: p.bench.poleOff });
      break;
    case 'sphericalMirror':
      emitF29(w, 'INSPECT_SPHERICAL', 'INFO', { kind: o.id === 'convex01' ? 'convexo' : 'cóncavo', cm: Math.abs(o.id === 'convex01' ? p.bench.Rconvex : p.bench.Rconcave) });
      break;
    case 'lens':
      emitF29(w, 'INSPECT_LENS', 'INFO');
      break;
    case 'screen':
      emitF29(w, 'INSPECT_SCREEN', 'INFO');
      break;
    case 'objectLamp':
      emitF29(w, 'INSPECT_OBJECT', 'INFO', { mm: p.bench.objMm });
      break;
    case 'mirrorHolder':
      emitF29(w, 'INSPECT_HOLDER', 'INFO', { off: p.bench.poleOff });
      break;
    default:
      emitF29(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

/** Nombre del filtro en los avisos. */
const FILTER_ES: Record<string, string> = { none: 'ninguno (luz blanca)', red: 'rojo', green: 'verde', blue: 'azul' };

const POSE_SUPPORTS = new Set(['bench', 'hand', 'case01', 'case02']);
const ON_PLATFORM: Record<string, 'mirror' | 'block'> = { mirror01: 'mirror', block01: 'block' };

function setPose(w: F29World, id: string, pose: Pose, support?: string): F29DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  if (ON_PLATFORM[id] && w.platform.item === ON_PLATFORM[id]) {
    if (w.platform.screwed) {
      // Sacar el elemento atornillado: el tornillo lo sujeta (F29-E39).
      errF29(w, 'E39', 'ELEMENT_SCREWED_MOVE', 'WARN', { id });
      return { ok: false, code: 'SCREWED' };
    }
    return { ok: false, code: 'ON_PLATFORM' };
  }
  if ((id === 'concave01' && w.bench.mounted === 'concave') || (id === 'convex01' && w.bench.mounted === 'convex')) return { ok: false, code: 'MOUNTED' };
  if (pose.z < -0.5) {
    // Bajo la mesada: no hay dónde ponerlo (F29-E15).
    errF29(w, 'E15', 'BELOW_BENCH', 'WARN', { id });
    return { ok: false, code: 'BELOW_BENCH' };
  }
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  if (id === 'lamp01') {
    if (o.support === 'hand' && pose.z > 3 && w.lamp.on) {
      // Levantar la fuente encendida: el haz barre la sala a la altura de los ojos (F29-E33). El interbloqueo corta.
      w.lamp.interlocked = true;
      errF29(w, 'E33', 'EYE_HAZARD', 'CRITICAL');
      if (!w.safety.block) w.safety.block = { code: 'EYE_HAZARD', since: w.timeS };
    }
    if (o.support !== 'hand') {
      o.pose = { x: (G.lamp.x0 + G.lamp.x1) / 2, y: (G.lamp.y0 + G.lamp.y1) / 2, z: 0, rotationRad: 0 };
      w.lamp.interlocked = false;
    }
    return { ok: true };
  }
  if (o.support === 'bench' || o.support === 'case01' || o.support === 'case02') {
    if (o.support === 'bench' && pose.z > 3 && !w.damaged[id]) {
      // Soltado en el aire, sin apoyo: el elemento óptico cae y se raya o desportilla (F29-E13). Bajarlo a la mesada no daña.
      w.damaged[id] = true;
      errF29(w, 'E13', 'DROPPED', 'CRITICAL', { id });
    }
    // Vuelve a su lugar en la bandeja (la escena no deja piezas sueltas sobre la mesada).
    o.support = id === 'mirror01' || id === 'block01' ? 'case01' : 'case02';
    o.pose = { ...o.pose, z: 0 };
  }
  return { ok: true };
}

// ─────────────────────────── Fuente de rayos ───────────────────────────

function lampPower(w: F29World, on: boolean): F29DispatchResult {
  const L = w.lamp;
  if (on && w.objects.lamp01?.support === 'hand') {
    errF29(w, 'E33', 'EYE_HAZARD', 'CRITICAL');
    L.on = true;
    L.interlocked = true;
    if (!w.safety.block) w.safety.block = { code: 'EYE_HAZARD', since: w.timeS };
    return { ok: true };
  }
  L.on = on;
  if (on) {
    flagF29(w, 'lampOn');
    if (L.filter === 'none') emitF29(w, 'WHITE_LIGHT', 'INFO');
  } else rearmErrF29(w, 'E19');
  emitF29(w, on ? 'LAMP_ON' : 'LAMP_OFF', 'INFO');
  return { ok: true };
}

/** Cambiar rendija o filtro con la fuente encendida: la carcasa caliente y el haz sin tapar (F29-E18). */
function lampChange(w: F29World, apply: () => void, what: string, to: string): F29DispatchResult {
  if (w.lamp.on) errF29(w, 'E18', 'CHANGE_WITH_LAMP_ON', 'WARN', { what });
  else rearmErrF29(w, 'E18');
  apply();
  w.configVersion++;
  emitF29(w, what === 'slit' ? 'SLIT_SET' : 'FILTER_SET', 'INFO', { to });
  return { ok: true };
}

// ─────────────────────────── Plataforma y elemento ───────────────────────────

function rotatePlatform(w: F29World, deg: number): F29DispatchResult {
  const pl = w.platform;
  if (pl.locked) {
    // Forzar el disco con la traba puesta (F29-E14).
    errF29(w, 'E14', 'FORCED_LOCK', 'WARN', { what: 'platform' });
    return { ok: false, code: 'LOCKED' };
  }
  rearmErrF29(w, 'E14');
  const a = r2(clamp(deg, -180, 180));
  if (a !== pl.angleDeg) {
    pl.angleDeg = a;
    pl.settleUntil = w.timeS + w.params.disc.settleS;
  }
  return { ok: true, value: a };
}

function placementError(w: F29World, n: number) {
  const h = (k: string) => hashRandom(w.seed, `${k}${n}`) - 0.5;
  if (w.scenarios.includes(SF29.MISALIGNED)) return { offT: 0.5, offN: -0.3, skewDeg: 3 };
  if (w.scenarios.includes(SF29.TOLERANCE)) return { offT: 0.15, offN: 0, skewDeg: 0 };
  return { offT: r2(0.3 + 0.4 * h('t')), offN: r2(0.4 * h('n')), skewDeg: r2(1.2 + 1.2 * h('s')) };
}

function placeElement(w: F29World, item: 'mirror' | 'block' | 'lens', on: boolean): F29DispatchResult {
  const pl = w.platform;
  if (item === 'lens') return { ok: false, code: 'NOT_FOR_PLATFORM' };
  if (item !== 'mirror' && item !== 'block') return { ok: false, code: 'UNKNOWN' };
  const id = item === 'mirror' ? 'mirror01' : 'block01';
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (on) {
    if (pl.item !== 'none') {
      // Dos elementos al mismo asiento (F29-E16).
      errF29(w, 'E16', 'SEAT_TAKEN', 'WARN', { id });
      return { ok: false, code: 'SEAT_TAKEN' };
    }
    rearmErrF29(w, 'E16');
    const n = bumpCount(w, 'placements');
    Object.assign(pl, { item, orient: 'flat', screwed: false, ...placementError(w, n) });
    o.support = 'platform01';
    o.pose = { x: G.P.x, y: G.P.y, z: G.discTop, rotationRad: 0 };
    w.configVersion++;
    emitF29(w, 'ELEMENT_PLACED', 'INFO', { id });
    return { ok: true };
  }
  if (pl.item !== item) return { ok: false, code: 'NOT_PLACED' };
  if (pl.screwed) {
    errF29(w, 'E39', 'ELEMENT_SCREWED_MOVE', 'WARN', { id });
    return { ok: false, code: 'SCREWED' };
  }
  rearmErrF29(w, 'E39');
  Object.assign(pl, { item: 'none', screwed: false, skewDeg: 0, offT: 0, offN: 0 });
  o.support = 'case01';
  const r = item === 'mirror' ? G.mirrorAside : G.blockAside;
  o.pose = { x: (r[0] + r[1]) / 2, y: (r[2] + r[3]) / 2, z: 0, rotationRad: 0 };
  w.configVersion++;
  emitF29(w, 'ELEMENT_REMOVED', 'INFO', { id });
  return { ok: true };
}

const bumpCount = (w: F29World, k: string) => {
  bumpF29(w, k);
  return w.evidence[k];
};

function flipBlock(w: F29World, orient?: 'flat' | 'curved'): F29DispatchResult {
  const pl = w.platform;
  if (pl.item !== 'block') return { ok: false, code: 'NO_BLOCK' };
  if (pl.screwed) {
    errF29(w, 'E39', 'ELEMENT_SCREWED_MOVE', 'WARN', { id: 'block01' });
    return { ok: false, code: 'SCREWED' };
  }
  const to = orient === 'flat' || orient === 'curved' ? orient : pl.orient === 'flat' ? 'curved' : 'flat';
  if (to !== pl.orient) {
    pl.orient = to;
    w.configVersion++;
  }
  emitF29(w, 'BLOCK_FLIPPED', 'INFO', { face: to === 'flat' ? 'plana' : 'curva' });
  return { ok: true };
}

/** Centrar, alinear o girar el elemento: con el tornillo puesto no se mueve (E39); con la traba suelta arrastra el disco (E44). */
function adjustElement(w: F29World, what: string, apply: () => void): F29DispatchResult {
  const pl = w.platform;
  if (pl.item === 'none') return { ok: false, code: 'NO_ELEMENT' };
  if (pl.screwed) {
    errF29(w, 'E39', 'ELEMENT_SCREWED_MOVE', 'WARN', { id: pl.item });
    return { ok: false, code: 'SCREWED' };
  }
  rearmErrF29(w, 'E39');
  apply();
  if (!pl.locked) {
    pl.angleDeg = r2(pl.angleDeg + DRIFT_DEG);
    pl.settleUntil = w.timeS + w.params.disc.settleS;
    errF29(w, 'E44', 'PLATFORM_DRIFT', 'WARN', { deg: DRIFT_DEG });
  } else rearmErrF29(w, 'E44');
  w.configVersion++;
  emitF29(w, 'ELEMENT_ADJUSTED', 'INFO', { what });
  return { ok: true };
}

// ─────────────────────────── Fotómetro ───────────────────────────

function zeroDetector(w: F29World): F29DispatchResult {
  const d = w.detector;
  if (!d.on) return { ok: false, code: 'NO_POWER' };
  if (!d.connected) return { ok: false, code: 'UNPLUGGED' };
  // El cero quita lo que entra en ese momento: si entra el haz, lo resta de todas las lecturas (F29-E03).
  const coll = detectorPowerF29(w);
  d.zeroedRange = d.range;
  d.zeroBias = r4(coll);
  flagF29(w, 'detectorZeroed');
  if (coll > 1) {
    errF29(w, 'E03', 'BAD_ZERO', 'WARN', { uw: Math.round(coll) });
    emitF29(w, 'DETECTOR_ZEROED', 'WARN', { range: rangeMax(w) });
  } else emitF29(w, 'DETECTOR_ZEROED', 'INFO', { range: rangeMax(w) });
  return { ok: true };
}

function moveDetector(w: F29World, deg: number): F29DispatchResult {
  const d = w.detector;
  const a = r2(((num(deg) % 360) + 360) % 360);
  if (a !== d.psiDeg) {
    d.psiDeg = a;
    d.settleUntil = w.timeS + w.params.detector.settleS;
  }
  return { ok: true, value: a };
}

// ─────────────────────────── Lecturas ───────────────────────────

function setupOf(w: F29World): F29Setup {
  const pl = w.platform;
  const c = w.bench.carriages;
  return {
    phi: pl.angleDeg, item: pl.item, orient: pl.orient, filter: w.lamp.filter, slit: w.lamp.slit, aimCm: w.lamp.aimCm, offT: pl.offT, offN: pl.offN, skewDeg: pl.skewDeg,
    psi: w.detector.psiDeg, range: w.detector.range,
    sObj: c.object.s, sMir: c.mirror.s, sScr: c.screen.s, mounted: w.bench.mounted, aperture: w.bench.aperture,
    trueN: r6(trueIndexF29(w)), trueF: Number.isFinite(trueFocalF29(w)) ? r4(trueFocalF29(w)) : 0,
  };
}

const PREFIX: Record<ReadingF29['kind'], string> = { angle: 'a', critical: 'c', intensity: 'I', ruler: 'x', image: 'h' };

function addReading(w: F29World, r: Omit<ReadingF29, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number }): ReadingF29 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF29 = { ...r, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const FLAG_ERR: Record<string, [string, string]> = {
  NO_POWER: ['E01', 'DETECTOR_OFF'],
  UNPLUGGED: ['E02', 'DETECTOR_UNPLUGGED'],
  NO_ZERO: ['E03', 'NOT_ZEROED'],
  BAD_ZERO: ['E03', 'BAD_ZERO'],
  REVERSED: ['E04', 'DETECTOR_REVERSED'],
  CLIPPED: ['E05', 'DETECTOR_SATURATED'],
  UNLOCKED: ['E06', 'READ_BEFORE_STABLE'],
  UNSTABLE: ['E06', 'READ_BEFORE_STABLE'],
  UNCLAMPED: ['E06', 'READ_BEFORE_STABLE'],
  RANGE_AFTER_ZERO: ['E07', 'RANGE_AFTER_ZERO'],
  VIBRATION: ['E17', 'BENCH_VIBRATION'],
  SURFACE_REF: ['E21', 'ANGLE_FROM_SURFACE'],
  SKEWED: ['E22', 'ELEMENT_SKEWED'],
  BEHIND_MIRROR: ['E23', 'DETECTOR_BEHIND_MIRROR'],
  NO_REFRACTED: ['E25', 'NO_REFRACTED_BEAM'],
  NO_REAL_IMAGE: ['E26', 'NO_REAL_IMAGE'],
  LARGE_APERTURE: ['E27', 'LARGE_APERTURE'],
  PARALLAX: ['E30', 'VIEW_PARALLAX'],
  OFF_CENTER: ['E31', 'ELEMENT_OFF_CENTER'],
  IN_BEAM: ['E37', 'DETECTOR_IN_BEAM'],
  BROADBAND: ['E38', 'WHITE_LIGHT_READ'],
  AIM_OFF: ['E41', 'BEAM_OFF_AXIS'],
  NO_TIR: ['E43', 'NO_TIR_FLAT'],
  BACK_HIT: ['E45', 'MIRROR_BACK_HIT'],
};
export const FLAG_ERR_F29 = FLAG_ERR;

const raiseFlags = (w: F29World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF29(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF29(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

/** Banderas del montaje de la mesa de rayos que afectan una lectura del transportador o del fotómetro. */
function tableFlags(w: F29World, tr: TraceResult): string[] {
  const pl = w.platform;
  const f: string[] = [];
  if (!pl.locked) f.push('UNLOCKED');
  if (w.timeS < pl.settleUntil) f.push('UNSTABLE');
  if (pl.item !== 'none') {
    if (!pl.screwed) f.push('UNCLAMPED');
    if (Math.abs(pl.skewDeg) > TOL_F29.skewDeg) f.push('SKEWED');
    if (Math.hypot(pl.offT, pl.offN) > TOL_F29.offCm) f.push('OFF_CENTER');
    if (Math.abs(w.lamp.aimCm) > TOL_F29.aimCm) f.push('AIM_OFF');
    if (w.damaged[pl.item === 'mirror' ? 'mirror01' : 'block01']) f.push('DAMAGED');
  }
  if (w.lamp.filter === 'none') f.push('BROADBAND');
  if (w.lamp.slit === 'multi') f.push('MULTI_SLIT');
  if (tr.detectorBlocks) f.push('IN_BEAM');
  if (tr.backHit) f.push('BACK_HIT');
  return f;
}

function readAngle(w: F29World, beam: BeamName, ref: 'normal' | 'surface', viewDeg: number): F29DispatchResult {
  if (beam !== 'incident' && beam !== 'reflected' && beam !== 'refracted') return { ok: false, code: 'UNKNOWN' };
  const p = w.params;
  if (!w.lamp.on || w.lamp.interlocked) return { ok: false, code: 'NO_BEAM' };
  if (beam !== 'incident' && w.platform.item === 'none') return { ok: false, code: 'NO_ELEMENT' };
  const tr = traceRayTable(w);
  const b = pickBeam(w, tr, beam);
  const flags = tableFlags(w, tr);
  if (!b) {
    // El cabezal del fotómetro corta el haz antes del disco: no llega ningún rayo que leer (F29-E37).
    if (tr.detectorBlocks) {
      raiseFlags(w, ['IN_BEAM'], 'platform01');
      return { ok: false, code: 'DETECTOR_IN_BEAM' };
    }
    if (beam !== 'refracted' || w.platform.item !== 'block') return { ok: false, code: 'NO_BEAM' };
    // Buscar el refractado cuando hay reflexión total interna: no hay haz que leer (F29-E25).
    const qf = [...new Set([...flags, 'NO_REFRACTED'])];
    raiseFlags(w, qf, 'platform01');
    const r = addReading(w, {
      kind: 'angle', instrumentId: 'platform01', value: NaN, unit: '°', resolution: p.disc.resDeg, uncertainty: p.uB.angleDeg, sourceObjectIds: ['platform01', 'block01'], qualityFlags: qf,
      trueValue: 0, target: beam, ref, aux: null, setup: setupOf(w),
    });
    emitF29(w, 'ANGLE_READ', 'WARN', { deg: NaN });
    return { ok: true, id: r.id, value: NaN };
  }
  const truth = discAngleOf(w, b.q);
  let v = truth;
  const view = clamp(viewDeg, -80, 80);
  if (Math.abs(view) > 5) {
    // El haz va a 3 mm sobre la escala grabada: mirado de costado se proyecta sobre otra marca.
    flags.push('PARALLAX');
    v += Math.atan((p.disc.gapCm * Math.tan(view * DEG)) / p.disc.R) / DEG;
  }
  if (ref === 'surface') {
    flags.push('SURFACE_REF');
    v = 90 - v;
  }
  v += gaussF29(w) * p.disc.noiseDeg * p.noiseFactor;
  const value = quant(Math.max(0, v), p.disc.resDeg);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'platform01');
  const src = ['platform01', 'lamp01'];
  if (w.platform.item !== 'none') src.push(w.platform.item === 'mirror' ? 'mirror01' : 'block01');
  const r = addReading(w, {
    kind: 'angle', instrumentId: 'platform01', value, unit: '°', resolution: p.disc.resDeg, uncertainty: p.uB.angleDeg, sourceObjectIds: src, qualityFlags: qf,
    trueValue: r6(truth), target: beam, ref, aux: r4(b.p), setup: setupOf(w),
  });
  emitF29(w, 'ANGLE_READ', warnIf(qf), { deg: value });
  return { ok: true, id: r.id, value };
}

function readCritical(w: F29World, viewDeg: number): F29DispatchResult {
  const p = w.params;
  if (w.platform.item !== 'block') return { ok: false, code: 'NO_BLOCK' };
  if (!w.lamp.on || w.lamp.interlocked) return { ok: false, code: 'NO_BEAM' };
  const tr = traceRayTable(w);
  const flags = tableFlags(w, tr);
  const thc = criticalTrueF29(w);
  if (w.platform.orient === 'flat') {
    // Con la cara plana hacia la fuente el haz va de aire a vidrio: no hay ángulo crítico (F29-E43).
    const qf = [...new Set([...flags, 'NO_TIR'])];
    raiseFlags(w, qf, 'platform01');
    const r = addReading(w, {
      kind: 'critical', instrumentId: 'platform01', value: NaN, unit: '°', resolution: p.disc.resDeg, uncertainty: p.uB.angleDeg, sourceObjectIds: ['platform01', 'block01'], qualityFlags: qf,
      trueValue: r6(thc), target: 'critical', ref: 'normal', aux: null, setup: setupOf(w),
    });
    emitF29(w, 'CRITICAL_READ', 'WARN', { deg: NaN });
    return { ok: true, id: r.id, value: NaN };
  }
  const inc = tr.entry ? discAngleOf(w, tr.entry.q) : NaN;
  if (!tr.tir) flags.push('BEFORE_CRITICAL');
  else if (inc - thc > 1.5) flags.push('PAST_CRITICAL');
  let v = inc;
  const view = clamp(viewDeg, -80, 80);
  if (Math.abs(view) > 5) {
    flags.push('PARALLAX');
    v += Math.atan((p.disc.gapCm * Math.tan(view * DEG)) / p.disc.R) / DEG;
  }
  v += gaussF29(w) * p.disc.noiseDeg * p.noiseFactor;
  const value = Number.isFinite(v) ? quant(v, p.disc.resDeg) : NaN;
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'platform01');
  const r = addReading(w, {
    kind: 'critical', instrumentId: 'platform01', value, unit: '°', resolution: p.disc.resDeg, uncertainty: p.uB.angleDeg, sourceObjectIds: ['platform01', 'block01', 'lamp01'], qualityFlags: qf,
    trueValue: r6(thc), target: 'critical', ref: 'normal', aux: null, setup: setupOf(w),
  });
  emitF29(w, 'CRITICAL_READ', warnIf(qf), { deg: value });
  return { ok: true, id: r.id, value };
}

/** Haz que entra por la ventana del fotómetro (nombre) o 'none'. */
function caughtBeam(w: F29World, tr: TraceResult): string {
  if (w.detector.reversed) return 'none';
  const acc = w.params.detector.acceptDeg;
  if (w.platform.item === 'none') return tr.exits.some((e) => e.central && angDiff(e.psi, w.detector.psiDeg) <= acc) ? 'incident' : 'none';
  for (const name of ['reflected', 'refracted'] as const) {
    const b = pickBeam(w, tr, name);
    if (b && angDiff(b.psi, w.detector.psiDeg) <= acc) return name;
  }
  // Otro haz central (reflejos internos o salidas secundarias).
  for (const e of tr.exits) if (e.central && angDiff(e.psi, w.detector.psiDeg) <= acc) return 'other';
  return 'none';
}

function readIntensity(w: F29World): F29DispatchResult {
  const p = w.params;
  const d = w.detector;
  const tr = traceRayTable(w);
  const coll = detectorBeamPower(w, tr);
  const flags = tableFlags(w, tr).filter((f) => f !== 'PARALLAX');
  if (!d.on) flags.push('NO_POWER');
  else if (!d.connected) flags.push('UNPLUGGED');
  if (d.on && w.timeS < d.settleUntil) flags.push('UNSTABLE');
  if (d.reversed) flags.push('REVERSED');
  if (d.zeroedRange === null) flags.push('NO_ZERO');
  else if (d.zeroedRange !== d.range) flags.push('RANGE_AFTER_ZERO');
  if (d.zeroBias > 1) flags.push('BAD_ZERO');
  if (w.platform.item === 'mirror') {
    // Fotómetro del lado del respaldo del espejo: ahí no llega luz (F29-E23).
    const [x, y] = detectorXY(w);
    const f = elementFrame(w);
    if ((x - f.C[0]) * f.n[0] + (y - f.C[1]) * f.n[1] < -1) flags.push('BEHIND_MIRROR');
  }
  let value = NaN;
  if (d.on && d.connected) {
    let raw = coll + p.detector.ambient + offsetOf(w, d.range) + gaussF29(w) * p.detector.noise * p.noiseFactor;
    if (d.zeroedRange) raw -= p.detector.ambient + offsetOf(w, d.zeroedRange) + d.zeroBias;
    if (raw > rangeMax(w)) flags.push('CLIPPED');
    value = quant(Math.min(rangeMax(w), raw), rangeRes(w));
  }
  const qf = [...new Set(flags)].filter((f) => f !== 'SKEWED' || w.platform.item !== 'none');
  raiseFlags(w, qf, 'detector01');
  const r = addReading(w, {
    kind: 'intensity', instrumentId: 'detector01', value, unit: 'µW', resolution: rangeRes(w), uncertainty: p.uB.intensityRel, sourceObjectIds: ['detector01', 'meter01', 'lamp01'], qualityFlags: qf,
    trueValue: r6(coll), target: caughtBeam(w, tr), aux: rangeMax(w), setup: setupOf(w),
  });
  emitF29(w, 'INTENSITY_READ', warnIf(qf), { uw: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Banco de espejos ───────────────────────────

function mountMirror(w: F29World, which: 'concave' | 'convex' | 'lens' | 'none'): F29DispatchResult {
  const b = w.bench;
  if (which === 'lens') {
    // La lente no es un espejo: en el aro no forma imagen por reflexión (F29-E29).
    errF29(w, 'E29', 'LENS_IN_HOLDER', 'WARN');
    return { ok: false, code: 'NOT_A_MIRROR' };
  }
  if (which === 'none') {
    if (b.mounted === 'none') return { ok: true };
    const id = b.mounted === 'concave' ? 'concave01' : 'convex01';
    b.mounted = 'none';
    if (w.objects[id]) w.objects[id].support = 'case02';
    w.configVersion++;
    emitF29(w, 'MIRROR_UNMOUNTED', 'INFO', { id });
    return { ok: true };
  }
  if (which !== 'concave' && which !== 'convex') return { ok: false, code: 'UNKNOWN' };
  if (b.mounted !== 'none') return { ok: false, code: 'HOLDER_TAKEN' };
  const id = which === 'concave' ? 'concave01' : 'convex01';
  if (w.objects[id]?.support === 'hand') return { ok: false, code: 'IN_HAND' };
  b.mounted = which;
  if (w.objects[id]) w.objects[id].support = 'holder01';
  b.settleUntil = w.timeS + w.params.bench.settleS;
  w.configVersion++;
  emitF29(w, 'MIRROR_MOUNTED', 'INFO', { kind: which === 'concave' ? 'cóncavo' : 'convexo' });
  return { ok: true };
}

const ORDER: CarriageId[] = ['mirror', 'screen', 'object'];

function moveCarriage(w: F29World, id: CarriageId, cm: number): F29DispatchResult {
  const b = w.bench;
  const c = b.carriages[id];
  if (!c) return { ok: false, code: 'UNKNOWN' };
  if (c.clamped) {
    errF29(w, 'E14', 'FORCED_LOCK', 'WARN', { what: id });
    return { ok: false, code: 'CLAMPED' };
  }
  rearmErrF29(w, 'E14');
  let s = r2(clamp(cm, G.sMin, G.sMax));
  // Los carros no se atraviesan: tope contra el vecino (F29-E32).
  const i = ORDER.indexOf(id);
  const [e0, e1] = G.extent[id];
  let hit = false;
  if (i > 0) {
    const nb = ORDER[i - 1];
    const lim = b.carriages[nb].s + G.extent[nb][1] - e0;
    if (s < lim) {
      s = r2(lim);
      hit = true;
    }
  }
  if (i < ORDER.length - 1) {
    const nb = ORDER[i + 1];
    const lim = b.carriages[nb].s + G.extent[nb][0] - e1;
    if (s > lim) {
      s = r2(lim);
      hit = true;
    }
  }
  const dist = Math.abs(s - c.s);
  if (hit) {
    errF29(w, 'E32', 'CARRIAGE_COLLISION', 'WARN', { id });
    b.vibUntil = w.timeS + 2;
  } else rearmErrF29(w, 'E32');
  if (dist > SLAM_CM) {
    // Un empujón largo de una sola vez: el carro golpea y el banco vibra (F29-E17).
    errF29(w, 'E17', 'CARRIAGE_SLAM', 'WARN', { cm: Math.round(dist) });
    b.vibUntil = w.timeS + 3;
  } else rearmErrF29(w, 'E17');
  if (dist > 0) {
    c.s = s;
    b.settleUntil = w.timeS + w.params.bench.settleS;
    w.configVersion++;
  }
  return { ok: true, value: s };
}

function readRail(w: F29World, target: CarriageId, viewDeg: number): F29DispatchResult {
  const p = w.params;
  const c = w.bench.carriages[target];
  if (!c) return { ok: false, code: 'UNKNOWN' };
  const flags: string[] = [];
  if (!c.clamped) flags.push('UNCLAMPED');
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 5) {
    flags.push('PARALLAX');
    shift = p.bench.gapCm * Math.tan(view * DEG);
  }
  const value = quant(c.s + shift, p.bench.resRuler);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'bench01');
  const r = addReading(w, {
    kind: 'ruler', instrumentId: 'bench01', value, unit: 'cm', resolution: p.bench.resRuler, uncertainty: p.uB.rulerCm, sourceObjectIds: ['bench01', target === 'mirror' ? 'holder01' : target === 'screen' ? 'screen01' : 'objlamp01'],
    qualityFlags: qf, trueValue: c.s, target, aux: null, setup: setupOf(w),
  });
  emitF29(w, 'RAIL_READ', warnIf(qf), { cm: value });
  return { ok: true, id: r.id, value };
}

function readImage(w: F29World): F29DispatchResult {
  const p = w.params;
  const b = w.bench;
  if (b.mounted === 'none') return { ok: false, code: 'NO_MIRROR' };
  if (!b.objLampOn) return { ok: false, code: 'OBJECT_OFF' };
  const img = benchImage(w);
  const flags: string[] = [];
  if ((['mirror', 'screen', 'object'] as const).some((k) => !b.carriages[k].clamped)) flags.push('UNCLAMPED');
  if (w.timeS < b.settleUntil) flags.push('UNSTABLE');
  if (w.timeS < b.vibUntil) flags.push('VIBRATION');
  if (b.aperture === 'large') flags.push('LARGE_APERTURE');
  const src = ['screen01', 'objlamp01', b.mounted === 'concave' ? 'concave01' : 'convex01'];
  if (!img.real || img.hits < 2 || !Number.isFinite(img.height)) {
    // Convexo u objeto dentro del foco: no hay imagen real que recoger en la pantalla (F29-E26).
    const qf = [...new Set([...flags, 'NO_REAL_IMAGE'])];
    raiseFlags(w, qf, 'screen01');
    const r = addReading(w, {
      kind: 'image', instrumentId: 'screen01', value: NaN, unit: 'mm', resolution: 0.5, uncertainty: p.uB.imageMm, sourceObjectIds: src, qualityFlags: qf, trueValue: 0, target: 'image', aux: null, setup: setupOf(w),
    });
    emitF29(w, 'IMAGE_READ', 'WARN', { mm: NaN, blur: NaN });
    return { ok: true, id: r.id, value: NaN };
  }
  if (img.blurMm > p.bench.sharpMm) flags.push('BLURRED');
  if (img.vignette > 0.3) flags.push('VIGNETTED');
  const shake = w.timeS < b.vibUntil ? 1.5 : 0;
  const h = img.height * 10 + gaussF29(w) * (0.1 * p.noiseFactor + shake);
  const value = quant(h, 0.5);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'screen01');
  const r = addReading(w, {
    kind: 'image', instrumentId: 'screen01', value, unit: 'mm', resolution: 0.5, uncertainty: p.uB.imageMm, sourceObjectIds: src, qualityFlags: qf,
    trueValue: r4(img.height * 10), target: 'image', aux: r4(img.blurMm), setup: setupOf(w),
  });
  emitF29(w, 'IMAGE_READ', warnIf(qf), { mm: value, blur: r2(img.blurMm) });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F29World): F29DispatchResult {
  if (w.lamp.on || w.bench.objLampOn) {
    // Cerrar con una fuente encendida (F29-E19).
    errF29(w, 'E19', 'CLOSE_WITH_LAMP_ON', 'WARN');
    return { ok: false, code: 'LAMP_ON' };
  }
  if (w.detector.on) return { ok: false, code: 'DETECTOR_ON' };
  if (w.platform.item !== 'none') return { ok: false, code: 'ELEMENT_ON_PLATFORM' };
  if (w.bench.mounted !== 'none') return { ok: false, code: 'MIRROR_MOUNTED' };
  if (Object.values(w.objects).some((o) => o.support === 'hand')) return { ok: false, code: 'IN_HAND' };
  rearmErrF29(w, 'E19');
  flagF29(w, 'stationClosed');
  emitF29(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F29World): F29DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (b.code === 'EYE_HAZARD' && w.lamp.on && w.objects.lamp01?.support === 'hand') return { ok: false, code: 'LAMP_ON' };
  w.safety.block = null;
  rearmErrF29(w, 'E33');
  emitF29(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

function updatePower(w: F29World) {
  const tr = traceRayTable(w);
  const p = tr.power;
  w.power = { input: r6(p.input), out: r6(p.out), absorbed: r6(p.absorbed), blocked: r6(p.blocked), dropped: r6(p.dropped) };
}

export function stepF29World(w: F29World): void {
  w.tick++;
  w.timeS = r6(w.timeS + w.params.dtS);
  // Mirar la pantalla con el convexo montado y el objeto encendido: no aparece imagen real (comparación de la etapa 4).
  if (w.bench.mounted === 'convex' && w.bench.objLampOn) flagF29(w, 'convexViewed');
  updatePower(w);
}

export function runF29For(w: F29World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF29World(w);
}

export function f29Summary(w: F29World) {
  return {
    phi: w.platform.angleDeg,
    item: w.platform.item,
    lamp: w.lamp.on,
    psi: w.detector.psiDeg,
    mounted: w.bench.mounted,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

/** Ayuda para la escena: normal de la línea 0° del disco. */
export const discNormalF29 = discNormal;
