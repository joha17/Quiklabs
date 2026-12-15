/**
 * Estado del mundo de F30 — difracción e interferencia con rendijas. Datos puros, serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm, z física vertical → eje Y de Three.js). El
 * dominio calcula la óptica en SI (λ, a, d, D e y en m; potencias en W; corrientes en A) y guarda cada estado con la
 * unidad del instrumento que lo fija: el micrómetro y la platina en mm, el carril en cm, la desalineación del láser en
 * mm (desplazamiento en el plano de las rendijas) y mrad (giro), las longitudes de onda en nm y el fotómetro en mV.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F30ObjKind = 'laser' | 'holder' | 'single' | 'double' | 'screen' | 'detector' | 'meter' | 'case' | 'lights' | 'tape' | 'rail';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F30Object {
  id: string;
  kind: F30ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Módulo de la fuente: tres diodos láser de baja potencia y una lámpara blanca colimada. */
export type SourceModule = 'red' | 'green' | 'violet' | 'white';

export interface SourceState {
  on: boolean;
  shutterOpen: boolean;
  module: SourceModule;
  /** Desplazamiento lateral del haz en el plano de las rendijas (mm) y giro del haz respecto del eje del carril (mrad). */
  offsetMm: number;
  tiltMrad: number;
  /** Cuenta los toques a los tornillos de alineación (cada ensayo guarda la versión con la que se hizo). */
  alignVersion: number;
}

/** Lo que ocupa la ranura del portamuestras. */
export type HolderModule = 'none' | 'single' | 'double';

/** Rendija simple de ancho variable con micrómetro. `widthMm` es lo que marca el tambor; el ancho verdadero suma el error de cero. */
export interface SingleSlitState {
  place: 'case' | 'holder' | 'hand';
  widthMm: number;
  zeroErrMm: number;
  chipped: boolean;
}

/** Diapositiva de doble rendija con tres pares; `posMm` es la posición del carro de la diapositiva (pares cada 10 mm). */
export interface DoubleSlideState {
  place: 'case' | 'holder' | 'hand';
  posMm: number;
  /** Corrimiento del índice de la diapositiva respecto del haz (mm): tolerancia de fabricación (S04). */
  indexErrMm: number;
  chipped: boolean;
  /** Pares verdaderos de esta diapositiva (mm): ancho a y separación d entre centros. */
  pairs: Array<{ a: number; d: number }>;
}

export interface ScreenState {
  /** Distancia verdadera plano de las rendijas → plano del detector (cm). */
  dCm: number;
  locked: boolean;
}

export interface DetectorState {
  /** Posición de la platina (mm, lo que marca su tambor) y corrimiento de su cero por un golpe (mm). */
  yMm: number;
  bumpMm: number;
  reversed: boolean;
  connected: boolean;
}

export interface MeterState {
  on: boolean;
  gainIdx: number;
  /** Corriente de entrada anulada por el cero (A) y si el cero se hizo con el obturador cerrado. */
  zeroA: number;
  zeroed: boolean;
  zeroOk: boolean;
  /** Luz ambiente (A) presente al hacer el cero. */
  zeroAmbientA: number;
  stepIdx: number;
  rangeIdx: number;
  slow: boolean;
  /** Salida filtrada del amplificador (mV) para la constante de tiempo del instrumento. */
  outMv: number;
  /** Corriente de oscuridad de este fotodiodo (A) y factor de responsividad (A/W). */
  darkA: number;
}

/** Un barrido de la platina con el fotómetro: posiciones (mm) y lecturas (cuentas × `lsbMv`). */
export interface ScanRun {
  id: number;
  t0: number;
  tEnd: number;
  /** Paso, alcance (±mm), ganancia y período por punto (s). */
  stepMm: number;
  rangeMm: number;
  gainIdx: number;
  periodS: number;
  y: number[];
  v: number[];
  lsbMv: number;
  /** Índice de la próxima muestra (la platina va de −alcance a +alcance). */
  next: number;
  total: number;
  /** Pasos de 0,05 s por punto y pasos que faltan para tomar el punto actual. */
  ticksPer: number;
  wait: number;
  /** Ruido de la salida (mV) y fondo de escala (mV) con que se registró: fijan el umbral de los rasgos. */
  sigmaMv: number;
  fsMv: number;
  /** Ondulación relativa del láser durante el registro: la banda de histéresis crece con el nivel de la señal. */
  rippleRel: number;
  flags: string[];
  trial: number;
  setup: F30Setup;
}

export interface F30Setup {
  module: HolderModule;
  source: SourceModule;
  /** Lo que marcan el tambor del micrómetro y la diapositiva (mm) y el par elegido (0–2, −1 entre pares). */
  widthMm: number;
  slidePosMm: number;
  pair: number;
  gainIdx: number;
  stepMm: number;
  rangeMm: number;
  lights: boolean;
  alignVersion: number;
  configVersion: number;
  run: number;
  /** Solo docente: D verdadera (m), λ verdadera (m), a y d verdaderos (m), régimen, número de Fresnel y centro del patrón (mm). */
  trueD: number;
  trueLambda: number;
  trueA: number;
  trueDsep: number;
  regime: 'FRAUNHOFER' | 'FRESNEL';
  fresnelN: number;
  centerMm: number;
}

export type ReadingKindF30 = 'spot' | 'distance' | 'width' | 'label' | 'wavelength' | 'intensity' | 'feature';

export interface ReadingF30 {
  id: string;
  trialId: string;
  kind: ReadingKindF30;
  instrumentId: string;
  value: number;
  unit: 'mm' | 'cm' | 'nm' | 'mV';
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
  /** Rasgo del barrido: 'min' o 'max' y su orden con signo (0 el máximo central). */
  channel?: string;
  index?: number;
  /** Intensidad del rasgo (mV) o ancho nominal del par (mm). */
  aux?: number | null;
  run?: number;
  setup?: Partial<F30Setup>;
  configVersion: number;
}

export interface SafetyStateF30 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F30Params {
  dtS: number;
  /** 'CURRICULAR': instrumentos ideales y sin ruido; 'REALISTIC': ruido, desalineación, cero y tolerancias reales. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  laser: {
    powerMw: number;
    /** Radio del haz (1/e² de la irradiancia) en el plano de las rendijas (mm). */
    w0Mm: number;
    lambdaNm: Record<'red' | 'green' | 'violet', number>;
    /** Desvío posible del diodo violeta respecto de su rótulo (nm): no tiene certificado. */
    violetSpreadNm: number;
    /** Lámpara blanca: longitudes de onda muestreadas (nm). */
    whiteNm: number[];
    /** Incertidumbre del certificado de cada módulo (nm). */
    certNm: number;
    /** Fluctuación relativa de la potencia (ruido). */
    rippleRel: number;
  };
  slit: { aMinMm: number; aMaxMm: number; resMm: number; zeroErrMm: number };
  slide: { pairs: Array<{ a: number; d: number }>; pitchMm: number; windowMm: number; minMm: number; maxMm: number };
  screen: { dMinCm: number; dMaxCm: number; dCalMinCm: number; slitToIndexCm: number; impactCmS: number };
  stage: { rangeMm: number; resMm: number; steps: number[]; ranges: number[] };
  det: { apertureMm: number; heightMm: number; responsivity: number };
  meter: { gains: number[]; fsMv: number; resMv: number; noiseMv: number; darkA: number; tauS: number; slowFactor: number };
  ambient: { onWm2: number; offWm2: number };
  spot: { resMm: number; noiseMm: number };
  tape: { resCm: number; noiseCm: number };
  /** Número de Fresnel desde el cual se usa la propagación de Fresnel. */
  fresnelN: number;
  /** Desalineación inicial del láser (mm y mrad, magnitud) y paso de los tornillos. */
  misalign: { offsetMm: number; tiltMrad: number; screwMm: number; screwMrad: number };
  noiseFactor: number;
  uB: { yMm: number; dCm: number; aMm: number; lambdaNm: number; spotMm: number };
  calibration: Record<string, CalibrationStatus>;
}

export interface F30World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F30Params;
  mode: string;
  objects: Record<string, F30Object>;
  source: SourceState;
  holder: { module: HolderModule };
  single: SingleSlitState;
  double: DoubleSlideState;
  screen: ScreenState;
  det: DetectorState;
  meter: MeterState;
  lights: { on: boolean; residual: number };
  /** λ verdadera del diodo violeta (nm, sin certificado). */
  violetNm: number;
  scanning: number | null;
  runs: Record<number, ScanRun>;
  runOrder: number[];
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF30>;
  readingOrder: string[];
  safety: SafetyStateF30;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  initialTotals: { laserMw: number; slideMm: number };
}
