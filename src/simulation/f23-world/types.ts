/**
 * Estado del mundo de F23 — inducción electromagnética: imán móvil y bobina. Datos puros, serializables y
 * deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio integra en SI: posición del carro
 * en m, velocidad en m/s, momento magnético en A·m², flujo enlazado Λ = NΦ en Wb (vueltas·Wb), fem y tensión en V,
 * corriente en A, resistencias en Ω, inductancias en H, energías en J. Las posiciones del dominio que comparte la
 * escena (x de la mesada) se guardan en cm y se convierten al integrar. Las lecturas conservan la unidad del
 * instrumento: V del voltímetro, V·s del área bajo la curva, m/s del codificador, V²·s de la integral de energía y Ω
 * del óhmetro.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F23ObjKind =
  | 'rail' | 'cart' | 'magnet' | 'coil' | 'stand' | 'rack' | 'logger' | 'probes' | 'load' | 'ohmmeter' | 'encoder';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F23Object {
  id: string;
  kind: F23ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

export type CoilId = 'coilA' | 'coilB' | 'coilC';
export type SeatId = 'mid' | 'end';

/** Bobina intercambiable: dónde está, si está invertida (normal hacia −x) y su corrimiento sobre el asiento. */
export interface CoilState {
  /** 'rack' (portabobinas), 'mid' (asiento central, el carril pasa por dentro), 'end' (asiento del extremo) o 'hand'. */
  at: SeatId | 'rack' | 'hand';
  reversed: boolean;
  /** Corrimiento a lo largo del carril sobre el asiento (cm) y su consigna (la mano lo desliza; F23-E36). */
  offsetCm: number;
  targetCm: number;
  /** Velocidad de la bobina en el último subpaso (m/s). */
  v: number;
}

export interface SeatState {
  /** Tornillo de sujeción apretado (la bobina no se puede sacar ni deslizar; F23-E14). */
  screwed: boolean;
}

/** Carro sobre el carril: posición del centro del imán (cm de la mesada), velocidad (m/s) y la mano. */
export interface CartState {
  xCm: number;
  v: number;
  /** La mano sostiene el carro y lo lleva hacia `targetCm` (cinemático, con rapidez limitada). */
  held: boolean;
  targetCm: number;
  /** Clip protector que sujeta el imán al carro. */
  clip: boolean;
  /** Golpe contra el tope pendiente de informar (m/s) y del último golpe. */
  lastHit: number;
  /** Intento de empujar el carro más allá del tope (cm) en el último paso. */
  pushCm: number;
}

/** Imán cilíndrico de NdFeB: en el carro (N hacia +x o hacia −x), en la mano o en el portabobinas. */
export interface MagnetState {
  on: 'cart' | 'hand' | 'bench';
  /** N hacia −x (invertido respecto de la flecha del carro). */
  flipped: boolean;
  /** Guarda de acero (keeper): cierra el circuito magnético; con ella puesta casi no sale campo. */
  keeper: boolean;
  /** Factor del momento por astillado tras una caída (1 = intacto). */
  chip: number;
}

export type ProbeId = 'red' | 'black';
export type TerminalId = 'p' | 'n';

/** Conexión de una punta del voltímetro: bobina y borne, o suelta. */
export interface ProbeState {
  coil: CoilId | null;
  term: TerminalId;
}

export type LoadSetting = 'open' | 10 | 1 | 0;

export interface LoadState {
  /** Bobina a la que están conectados los cables de la caja de carga (null: suelta). */
  coil: CoilId | null;
  setting: LoadSetting;
}

/** Óhmetro de cuatro hilos simplificado: puntas anuladas (cero de cables) y bobina medida. */
export interface OhmmeterState {
  nulled: boolean;
  leadOhm: number;
  settleUntil: number;
}

export interface EncoderState {
  connected: boolean;
  /** Sentido declarado del eje: +1 crece hacia +x; −1 invertido (F23-E04). */
  dir: 1 | -1;
}

/** Registrador con voltímetro diferencial (canal V) y entrada del codificador de posición (canal x). */
export interface LoggerState {
  on: boolean;
  rateHz: number;
  rangeIdx: number;
  /** Cero del voltímetro hecho y corrimiento residual (V). */
  zeroed: boolean;
  offsetV: number;
  /** Ganancia verdadera del canal V (1 calibrado). */
  gain: number;
  /** Retardo del sensor (s, filtro de primer orden; escenario S05) y estado del filtro (V). */
  lagS: number;
  lagV: number;
  settleUntil: number;
}

/** Un registro del registrador: canales muestreados a `rateHz` desde `t0`. */
export interface InductionRun {
  id: number;
  t0: number;
  tEnd: number;
  rateHz: number;
  /** Canales en cuentas enteras del conversor (× `lsb`): V (voltímetro) y x (codificador, cm). */
  ch: { V: number[]; x: number[] };
  lsb: { V: number; x: number };
  /** Rango del voltímetro (V) al grabar. */
  rangeV: number;
  flags: string[];
  trial: number;
  setup: F23Setup;
  /** Verdad física (solo docente): Λ máximo, rapidez máxima y extremos de la fem. */
  truth: { lambdaMax: number; vMax: number; epsMax: number; epsMin: number; minDistCm: number; moved: boolean; reversals: number };
}

export interface F23Setup {
  coil: CoilId | null;
  seat: SeatId | null;
  reversed: boolean;
  flipped: boolean;
  keeper: boolean;
  load: LoadSetting | 'none';
  probes: 'ok' | 'swapped' | 'open';
  encoder: boolean;
  encoderDir: 1 | -1;
  rateHz: number;
  rangeV: number;
  zeroed: boolean;
  run: number;
  /** Solo docente: N, R y L verdaderos de la bobina conectada. */
  N: number;
  R: number;
  L: number;
}

export type ReadingKindF23 = 'peak' | 'area' | 'speed' | 'energy' | 'resistance';

export interface ReadingF23 {
  id: string;
  trialId: string;
  kind: ReadingKindF23;
  instrumentId: string;
  value: number;
  unit: 'V' | 'V·s' | 'm/s' | 'V²·s' | 'Ω';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  target?: string;
  /** Signo pedido (pico +1/−1), lóbulo (área 1/2) o punto de la rapidez ('coil', 'in', 'out'). */
  sign?: number;
  lobe?: number;
  at?: string;
  /** Instante del pico o de la medida (s desde el inicio del registro). */
  aux?: number | null;
  run?: number;
  setup?: Partial<F23Setup>;
  configVersion: number;
}

export interface SafetyStateF23 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface CoilSpec {
  N: number;
  /** Resistencia (Ω) e inductancia propia (H) a 20 °C. */
  R: number;
  L: number;
  /** Radio interior y exterior del devanado y largo (m). */
  r1: number;
  r2: number;
  len: number;
  /** Bobina maciza (sin paso): no admite el carril por dentro. */
  solid: boolean;
}

export interface F23Params {
  dtS: number;
  /** Subpasos por paso lógico mientras algo se mueve o circula corriente. */
  subSteps: number;
  /** 'CURRICULAR': sin rozamiento ni ruido, sensores ideales; 'REALISTIC': rozamiento, ruido, corrimientos. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  mu0: number;
  gSI: number;
  /** Imán: momento (A·m²), largo y radio (m), masa (kg), dipolos de la cadena que lo representa. */
  magnet: { m: number; len: number; r: number; massKg: number; dipoles: number; keeperFactor: number; chipLoss: number };
  /** Carro: masa sin imán (kg), coeficiente de rodadura, restitución en los topes, rapidez máxima de la mano (m/s). */
  cart: { massKg: number; muRoll: number; restitution: number; handVmax: number; handTauS: number; hitSafe: number; hitDanger: number };
  coils: Record<CoilId, CoilSpec>;
  /** Puntos de Gauss en el radio del devanado. */
  radialNodes: number;
  /** Voltímetro: rangos (±V), bits del conversor, ruido (V), corrimiento sin cero (V), impedancia (Ω), estabilización (s). */
  volt: { ranges: number[]; bits: number; noiseV: number; offsetV: number; zin: number; settleS: number; gainSpread: number };
  /** Codificador: resolución (cm). */
  encoder: { resCm: number };
  /** Óhmetro: resolución (Ω), resistencia de las puntas (Ω), dispersión de calibración (relativa). */
  ohm: { resOhm: number; leadOhm: number; settleS: number; spread: number };
  /** Resistencia de contacto del corto (Ω). */
  shortOhm: number;
  rates: number[];
  /** Muestras mínimas por lóbulo para no avisar de ancho de banda (F23-E39). */
  minSamplesPerLobe: number;
  noiseFactor: number;
  uB: { V: number; v: number; ohm: number; mass: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía (J) desde la última reposición: ΔK + ΔU_L + Q_R + Q_roce + Q_golpe − W_mano = 0. */
export interface EnergyLedger {
  e0: number;
  hand: number;
  joule: number;
  friction: number;
  impact: number;
}

export interface F23World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F23Params;
  mode: string;
  objects: Record<string, F23Object>;
  cart: CartState;
  magnet: MagnetState;
  coils: Record<CoilId, CoilState>;
  seats: Record<SeatId, SeatState>;
  /** Corriente del circuito de la bobina conectada (A). */
  current: number;
  /** Última fem (V) y tensión en bornes (V) calculadas. */
  emf: number;
  vTerm: number;
  probes: Record<ProbeId, ProbeState>;
  load: LoadState;
  ohm: OhmmeterState;
  encoder: EncoderState;
  logger: LoggerState;
  /** Calibración verdadera de cada bobina (R real, relativo al nominal) y del óhmetro. */
  rTrue: Record<CoilId, number>;
  recording: number | null;
  runs: Record<number, InductionRun>;
  runOrder: number[];
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF23>;
  readingOrder: string[];
  safety: SafetyStateF23;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedger;
  initialTotals: { massKg: number };
}
