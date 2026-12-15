/**
 * Estado del mundo de F16 — calorimetría, equilibrio y conducción térmica. Datos puros, serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio integra en SI: masas en kg,
 * capacidades caloríficas en J/K, conductancias en W/K, potencias en W, energías en J y tiempos en s. Las temperaturas
 * ABSOLUTAS se guardan en °C (la referencia de la energía interna es 0 °C) y las DIFERENCIAS en K. Las lecturas
 * conservan la unidad del instrumento: g de la balanza, mL de la probeta, °C de las sondas, del termómetro y de los
 * termopares, cm de la regla y s del registrador.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F16ObjKind =
  | 'hotplate' | 'bath' | 'thermometer' | 'icebath' | 'tongs' | 'rack' | 'probe' | 'meter' | 'calorimeter' | 'cup' | 'lid' | 'stirrer'
  | 'balance' | 'cylinder' | 'jug' | 'waste' | 'block' | 'blockRack' | 'bar' | 'source' | 'tc' | 'logger' | 'ruler';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F16Object {
  id: string;
  kind: F16ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

export type Metal = 'al' | 'cu';
export type BlockId = 'blockAl' | 'blockCu';
export type ProbeId = 'probe1' | 'probe2';
export type TcId = 'tc1' | 'tc2' | 'tc3';
export type BarId = 'barAl' | 'barCu';

/** Lugar de un bloque metálico: soporte, baño caliente, calorímetro, platillo, pinza o mano. */
export type BlockPlace = 'rack' | 'bath' | 'cal' | 'balance' | 'tongs' | 'hand';
/** Lugar de una sonda: soporte, baño de hielo, baño caliente o calorímetro (por el orificio de la tapa). */
export type ProbePlace = 'rack' | 'ice' | 'bath' | 'cal';

export interface BlockState {
  metal: Metal;
  /** Masa (kg), calor específico verdadero (J/(kg·K)) y temperatura (°C). */
  m: number;
  c: number;
  T: number;
  place: BlockPlace;
  /** Instante en que salió del baño (s) o −1; el traslado se cuenta hasta que entra al calorímetro. */
  leftBathAt: number;
}

export interface BathState {
  /** Plancha encendida, consigna (°C), temperatura del agua del baño (°C) y su masa (kg). */
  on: boolean;
  setpointC: number;
  T: number;
  m: number;
  /** Rapidez de cambio de T (K/s) del último paso. */
  dTdt: number;
}

export interface ProbeState {
  connected: boolean;
  place: ProbePlace;
  /** Altura de la punta sobre el fondo del vaso cuando está en el calorímetro (cm). */
  tipCm: number;
  /** Temperatura de la punta (°C): sigue al medio con su constante de tiempo. */
  Tp: number;
  /** Cero y pendiente verdaderos del instrumento (display = scale·T + offset) y si se corrigieron. */
  offsetC: number;
  scale: number;
  zeroed: boolean;
  spanned: boolean;
  /** Rango del medidor: bajo (−10…50 °C, 0,01 °C) o alto (−10…120 °C, 0,1 °C). */
  range: 'low' | 'high';
  /** Instante desde el cual la punta está en su medio actual (s). */
  since: number;
}

export interface CupState {
  /** Vaso interior en la camisa del calorímetro o sobre el platillo. */
  place: 'jacket' | 'balance';
  /** Masa del vaso (kg) y su capacidad calorífica verdadera (J/K). */
  m: number;
  C: number;
  T: number;
  /** Agua en el vaso (kg) en dos zonas: inferior (40 %) y superior (60 %), cada una con su temperatura (°C). */
  water: number;
  Tlow: number;
  Tup: number;
  lid: boolean;
  /** Agitación activa hasta este instante (s). */
  stirUntil: number;
  /** Golpes del agitador desde el último reinicio. */
  strokes: number;
}

/** Ensayo de mezcla en curso (se reinicia al vaciar el vaso). */
export interface MixState {
  trial: number;
  metal: Metal | null;
  /** Instante en que entró el bloque (s, −1 sin bloque), duración del traslado (s), tiempo acumulado con la tapa abierta y el bloque dentro (s). */
  inAt: number;
  transferS: number;
  lidOffS: number;
  /** Masa de agua derramada después de pesarla (kg). */
  spilledKg: number;
  /** Agua pesada (kg) al leer la balanza en este ensayo, o −1. */
  weighedKg: number;
  /** Versión de la configuración de las sondas en la primera lectura del ensayo (−1 sin lecturas). */
  cfg: number;
  flags: string[];
}

export interface BalanceState {
  tared: boolean;
  /** Lo que había en el platillo al tarar (kg) y el corrimiento sin tarar (g). */
  tareKg: number;
  offsetG: number;
  settleUntil: number;
}

export interface CylinderState {
  /** Agua en la probeta (mL) a la temperatura de la jarra. */
  ml: number;
}

/** Barra de conducción: 30 nodos de 1 cm (el último bajo el mango aislante); temperatura por nodo (°C). */
export interface BarState {
  metal: Metal;
  T: number[];
  /** Base del soporte trabada; corrimiento de la barra fuera de la mordaza sin trabar (cm). */
  locked: boolean;
  driftCm: number;
}

/** Fuente caliente (bloque calefactor con termostato) y su acople. */
export interface SourceState {
  on: boolean;
  setpointC: number;
  T: number;
  /** Barra acoplada y extremo (metálico o mango de plástico), instante del acople (s). */
  bar: BarId | null;
  end: 'metal' | 'plastic';
  coupledAt: number;
  /** Protección térmica disparada (acople sobre plástico): se rearma al desacoplar. */
  tripped: boolean;
  /** Instante en que terminó el último registro con la fuente encendida y acoplada (s, −1). */
  idleSince: number;
}

export interface TcState {
  connected: boolean;
  /** Barra donde está la pinza (null: colgado del registrador), posición desde el extremo metálico (cm) y giro (°). */
  bar: BarId | null;
  xCm: number;
  tiltDeg: number;
}

/** Un registro de los termopares: muestras cada `intervalS` desde `t0`. */
export interface CondRun {
  id: number;
  t0: number;
  tEnd: number;
  intervalS: number;
  /** Barra acoplada al empezar e instante del acople relativo a t0 (s, null si ya estaba acoplada). */
  bar: BarId | null;
  tCouple: number | null;
  /** Muestras por canal en décimas de °C (enteros); NaN no: un canal sin señal queda vacío. */
  ch: Record<TcId, number[]>;
  /** Barra y posición de cada termopar al empezar. */
  where: Record<TcId, { bar: BarId | null; xCm: number; tiltDeg: number; connected: boolean }>;
  flags: string[];
}

export type ReadingKindF16 = 'mass' | 'volume' | 'temperature' | 'ruler' | 'delay';

export interface ReadingF16 {
  id: string;
  trialId: string;
  kind: ReadingKindF16;
  instrumentId: string;
  value: number;
  unit: 'g' | 'mL' | '°C' | 'cm' | 's';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  /** Qué se midió: cup, water, cupWater, block_al, block_cu, ice, bath, metal, water0, mix, air, ref, tc1…, bar. */
  target?: string;
  channel?: string;
  run?: number;
  /** Ensayo de mezcla, metal, barra y posición del termopar (cm) cuando corresponden. */
  setup?: { trial?: number; metal?: Metal | null; bar?: BarId | null; xCm?: number; probe?: ProbeId };
  configVersion: number;
}

export interface SafetyStateF16 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F16Params {
  dtS: number;
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  /** Agua: calor específico (J/(kg·K)) y densidad (g/mL). */
  cWater: number;
  rhoWater: number;
  /** Bloques: masa nominal (kg), calor específico verdadero (J/(kg·K)), densidad (g/cm³) y desvío realista relativo. */
  blocks: Record<Metal, { m: number; c: number; rho: number }>;
  spread: number;
  /** Vaso interior: masa (kg), calor específico (aluminio) y capacidad hasta el borde (mL). */
  cup: { m: number; c: number; capacityMl: number; radiusCm: number };
  /** Baño: masa de agua (kg), potencia máxima (W), ganancia del termostato (W/K), pérdida al ambiente (W/K), consigna máxima (°C). */
  bath: { m: number; pMax: number; gain: number; loss: number; maxC: number };
  /** Conductancias (W/K): bloque–baño, bloque–agua, bloque–vaso en seco, bloque–aire, agua–vaso, mezcla con y sin agitación, superficie con y sin tapa, vaso–camisa, vaso sobre la balanza. */
  g: { blockBath: Record<Metal, number>; blockWater: Record<Metal, number>; blockDry: number; blockAir: Record<Metal, number>; waterCup: number; mixStir: number; mixStill: number; lidOn: number; lidOff: number; jacket: number; open: number };
  /** Agitación por golpe del agitador (s). */
  stirS: number;
  /** Sondas: constante de tiempo (s), cero y pendiente sin corregir, rangos y resoluciones. */
  probe: { tauS: number; offsetC: number; scale: number; low: [number, number, number]; high: [number, number, number] };
  /** Termómetro de vidrio (referencia verificada): resolución (°C) y separación escala–capilar (cm) del paralaje. */
  thermo: { resC: number; gapCm: number };
  /** Probeta: resolución (mL) y paralaje (mL por tan del ángulo). */
  cyl: { resMl: number; parallaxMl: number };
  balance: { resG: number; offsetG: number; settleS: number };
  /** Barras: largo (cm), radio (m), conductividad (W/(m·K)), densidad (kg/m³), calor específico, coeficiente lateral h (W/(m²·K)), largo del mango (cm). */
  bar: { lenCm: number; r: number; k: Record<Metal, number>; rho: Record<Metal, number>; c: Record<Metal, number>; h: number; handleCm: number };
  /** Fuente: capacidad (J/K), potencia máxima (W), ganancia (W/K), pérdida (W/K), consigna, contacto (W/K) y disparo por espera (s). */
  source: { C: number; pMax: number; gain: number; loss: number; setpointC: number; contact: number; idleS: number };
  /** Termopares: resolución (°C) y ruido (°C). */
  tc: { resC: number; noiseC: number };
  intervals: number[];
  rulerResCm: number;
  rulerGapCm: number;
  /** Temperatura de la sala (°C) y del agua de la jarra (°C). */
  roomC: number;
  jugC: number;
  /** Umbral de quemadura al tocar sin pinza (°C), altura de caída con salpicadura (cm), traslado lento (s). */
  burnC: number;
  dropCm: number;
  slowTransferS: number;
  noiseFactor: number;
  uB: { massG: number; volMl: number; thermoC: number; probeC: number; tcC: number; rulerCm: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía (J): U − U₀ − Q_entrada + Q_salida = 0 (sistema + entorno). */
export interface EnergyLedger {
  u0: number;
  qIn: number;
  qOut: number;
}

export interface F16World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F16Params;
  mode: string;
  objects: Record<string, F16Object>;
  bath: BathState;
  blocks: Record<BlockId, BlockState>;
  /** Bloque sostenido (con la pinza o con la mano) o null. */
  holding: BlockId | null;
  probes: Record<ProbeId, ProbeState>;
  cup: CupState;
  mix: MixState;
  balance: BalanceState;
  cylinder: CylinderState;
  bars: Record<BarId, BarState>;
  source: SourceState;
  tcs: Record<TcId, TcState>;
  logger: { intervalS: number };
  recording: number | null;
  runs: Record<number, CondRun>;
  runOrder: number[];
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF16>;
  readingOrder: string[];
  safety: SafetyStateF16;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedger;
  roomC: number;
  jugC: number;
  initialTotals: { waterKg: number; metalKg: number };
}
