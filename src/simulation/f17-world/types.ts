/**
 * Estado del mundo de F17 — cargas, fuerza de Coulomb y campo eléctrico. Datos puros, serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio calcula en SI: cargas en C,
 * distancias en m, fuerzas en N, potenciales en V y campos en N/C (= V/m). Las lecturas conservan la unidad del
 * instrumento: nC del generador, cm de la regla y del calibre, mN del sensor de fuerza y de la sonda de campo, V del
 * electrómetro, del voltímetro y de la fuente. Los ángulos de montaje se guardan en grados y se convierten a radianes
 * solo dentro del cálculo.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F17ObjKind =
  | 'generator' | 'wand' | 'ground' | 'base' | 'forceSensor' | 'sphere' | 'carriage' | 'ruler' | 'caliper' | 'shield' | 'calMass' | 'board' | 'bead'
  | 'probe' | 'vprobe' | 'electrometer' | 'probeMeter' | 'paper' | 'electrode' | 'tip' | 'supply' | 'meter';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F17Object {
  id: string;
  kind: F17ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Conductores que pueden llevar carga: las dos esferas del banco, las tres fuentes del tablero y la carga de prueba. */
export type ChargeId = 'A' | 'B' | 'c1' | 'c2' | 'c3' | 'probe';
export type SourceId = 'c1' | 'c2' | 'c3';
export type ElectrodeId = 'elecL' | 'elecR';

/** Libro de carga (C): Σq − entregada + a tierra + fugada = 0 desde el inicio. */
export interface ChargeLedger {
  delivered: number;
  grounded: number;
  leaked: number;
}

/** Generador de carga de baja energía: consigna (nC) de lo que entrega la varilla al tocar un conductor. */
export interface GeneratorState {
  setNc: number;
  /** Error relativo de entrega (calibración del generador; 0 en el modo curricular). */
  bias: number;
}

/** Banco de Coulomb: esfera A en el sensor de fuerza, esfera B en un carro sobre el riel. */
export interface CoulombState {
  /** Posición del carro sobre la regla (cm desde el cero, el centro de A en reposo). */
  railCm: number;
  /** Corrimiento del soporte del sensor (cm, +x hacia B) cuando está sin trabar (F17-E28). */
  driftCm: number;
  /** Último instante (s) en que se movió el carro. */
  movedT: number;
  /** Pantalla conectada a tierra entre las esferas (F17-E25) y pesa patrón colgada del gancho. */
  shieldIn: boolean;
  calIn: boolean;
}

/**
 * Sensor de fuerza de la esfera A: un voladizo de segundo orden (frecuencia propia, amortiguamiento) cuya deflexión
 * `u` sigue la fuerza verdadera; se muestrea a `rateHz` y la lectura es la media del último segundo.
 */
export interface ForceSensorState {
  connected: boolean;
  secured: boolean;
  zeroed: boolean;
  /** Cero hecho con carga (absorbe la fuerza del momento como sesgo). */
  zeroLoaded: boolean;
  offsetN: number;
  scale: number;
  calibrated: boolean;
  tiltDeg: number;
  rangeIdx: number;
  rateHz: number;
  /** Golpe del carro contra la esfera: el voladizo queda corrido hasta el próximo cero (F17-E39). */
  knocked: boolean;
  u: number;
  du: number;
  /** Muestras del último segundo [t, valor indicado sin cuantizar] y fase del muestreo (s). */
  samples: Array<[number, number]>;
  nextSampleT: number;
}

/** Tablero de campo: fuentes sobre clavijas (coordenadas del tablero en cm) y la carga de prueba en su soporte. */
export interface BoardState {
  sources: Record<SourceId, { gx: number; gy: number; on: boolean }>;
  probe: { gx: number; gy: number };
  vprobe: { gx: number; gy: number; on: boolean };
  /** Versión de la configuración de cargas del tablero (cambia al cargar, descargar, poner o quitar una fuente). */
  version: number;
}

/** Sonda de fuerza de dos ejes bajo la carga de prueba. */
export interface ProbeSensorState {
  connected: boolean;
  zeroed: boolean;
  zeroLoaded: boolean;
  offsetX: number;
  offsetY: number;
  settleUntil: number;
}

/** Electrómetro de alta impedancia con su lápiz; sin el cable de tierra mide respecto de un potencial flotante. */
export interface ElectrometerState {
  grounded: boolean;
  floatV: number;
  settleUntil: number;
}

/** Papel conductor de 50 × 35 cm con dos electrodos fijados por pinzas (coordenadas del papel en cm). */
export interface PaperState {
  kind: 'point' | 'bar';
  elec: Record<ElectrodeId, { px: number; py: number }>;
  /** Gradiente de conductividad a lo ancho (0 uniforme; S11 no uniforme). */
  sigmaGrad: number;
  /** Versión de las condiciones de frontera (cambia al mover un electrodo o cambiar la conexión). */
  version: number;
  /** Instante del último cambio de frontera con la fuente encendida (transitorio, F17-E07). */
  changedT: number;
}

export type Terminal = '+' | '-';

/** Fuente de baja tensión DC: perilla 0–15 V con disyuntor a 12 V; un cable de cada electrodo a un borne (o suelto). */
export interface SupplyState {
  on: boolean;
  setV: number;
  wires: Record<ElectrodeId, Terminal | null>;
}

/** Multímetro: modo voltímetro o amperímetro, borne COM a un electrodo, punta móvil sobre el papel. */
export interface MeterState {
  mode: 'V' | 'A';
  com: ElectrodeId | null;
  zeroed: boolean;
  offsetV: number;
}

export interface TipState {
  px: number;
  py: number;
  pressed: boolean;
}

export type ReadingKindF17 = 'charge' | 'ruler' | 'gap' | 'force' | 'probeForce' | 'potential' | 'voltage' | 'supply';

export interface ReadingF17 {
  id: string;
  trialId: string;
  kind: ReadingKindF17;
  instrumentId: string;
  value: number;
  unit: 'nC' | 'cm' | 'mN' | 'V';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  /** A qué se aplicó: conductor cargado, eje de la sonda ('x'/'y'), 'center' de la regla, punto del papel… */
  target?: string;
  /** Coordenadas del punto medido (tablero o papel, cm) cuando corresponde. */
  px?: number | null;
  py?: number | null;
  setup?: F17Setup;
  configVersion: number;
}

/** Montaje al tomar una lectura (lo que permite saber si dos lecturas son del mismo ensayo). */
export interface F17Setup {
  /** Separación verdadera de centros (cm), posición del carro en la regla (cm) y versión de cargas del banco. */
  rCm: number;
  railCm: number;
  chargeVersion: number;
  /** Fuentes del tablero presentes y posición de la sonda (cm). */
  sources: string;
  probeGx: number;
  probeGy: number;
  boardVersion: number;
  /** Papel: versión de la frontera, consigna de la fuente, electrodos y conexión. */
  paperVersion: number;
  supplyV: number;
  /** Solo docente: cargas verdaderas (nC). */
  qA: number;
  qB: number;
}

export interface SafetyStateF17 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F17Params {
  dtS: number;
  /** 'CURRICULAR': cargas puntuales exactas, sin fugas ni ruido; 'REALISTIC': esferas conductoras (inducción), fugas y sensores reales. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  /** Constante de Coulomb (N·m²/C², exacta SI). */
  ke: number;
  /** Radio de las esferas del banco (m), de las fuentes del tablero (m) y de la carga de prueba (m). */
  sphereR: number;
  beadR: number;
  probeR: number;
  /** Carriles: separación mínima física (contacto, cm) y máxima (cm). */
  rMinCm: number;
  rMaxCm: number;
  /** Generador: rango (nC), resolución (nC), error de entrega en modo realista (relativo, máximo). */
  gen: { maxNc: number; resNc: number; biasMax: number };
  /** Fuga de carga por la humedad del aire (constante de tiempo, s; 0 sin fugas). */
  leakTauS: number;
  /** Sensor de fuerza: rangos (N) y resoluciones (N), cero sin hacer (N), escala sin calibrar, ruido (N), frecuencia propia (Hz), amortiguamiento, tasas (Hz). */
  force: { ranges: number[]; res: number[]; offsetN: number; uncalScale: number; noiseN: number; f0: number; zeta: number; rates: number[]; knockN: number; tiltMax: number };
  /** Pesa patrón de calibración (kg) y gravedad (m/s²). */
  calMassKg: number;
  g: number;
  /** Corrimiento del soporte sin trabar (cm/s por cada 100 µN de fuerza) y máximo (cm). */
  driftRate: number;
  driftMax: number;
  /** Regla: resolución (cm) y separación índice–escala (cm, paralaje); calibre: resolución (cm). */
  rulerResCm: number;
  rulerGapCm: number;
  caliperResCm: number;
  /** Sonda de campo: rango (N), resolución (N), cero sin hacer (N), ruido (N), estabilización (s). */
  probe: { rangeN: number; resN: number; offsetN: number; noiseN: number; settleS: number };
  /** Electrómetro: resolución (V), rango (V), potencial flotante sin tierra (V), estabilización (s). */
  electrometer: { resV: number; rangeV: number; floatV: number; settleS: number };
  /** Fuente: máximo de la perilla (V), límite seguro (V), resolución (V). */
  supply: { maxV: number; safeV: number; resV: number };
  /** Voltímetro: resolución (V), corrimiento sin cero (V), ruido (V), transitorio tras un cambio de frontera (s). */
  meter: { resV: number; offsetV: number; noiseV: number; transientS: number };
  /** Papel: ancho y profundidad (cm), paso de la malla (cm). */
  paper: { w: number; h: number; step: number };
  noiseFactor: number;
  /** Incertidumbres tipo B (estándar) de cada instrumento. */
  uB: { chargeNc: number; rulerCm: number; forceMn: number; probeMn: number; potentialV: number; voltageV: number; supplyV: number };
  calibration: Record<string, CalibrationStatus>;
}

export interface F17World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F17Params;
  mode: string;
  objects: Record<string, F17Object>;
  /** Carga verdadera de cada conductor (C). */
  q: Record<ChargeId, number>;
  ledger: ChargeLedger;
  /** Cargas asignadas por el protocolo docente (nC): las que la ruta y la guía piden. */
  protocol: { qA: number; qB: number; c1: number; c2: number; c3: number; probe: number };
  /** Versión de las cargas del banco (cambia al cargar, descargar o al compartir por contacto). */
  chargeVersion: number;
  gen: GeneratorState;
  coulomb: CoulombState;
  force: ForceSensorState;
  board: BoardState;
  probeSensor: ProbeSensorState;
  electrometer: ElectrometerState;
  paper: PaperState;
  supply: SupplyState;
  meter: MeterState;
  tip: TipState;
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF17>;
  readingOrder: string[];
  safety: SafetyStateF17;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  initialTotals: { chargeC: number };
}
