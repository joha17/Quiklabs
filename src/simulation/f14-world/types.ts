/**
 * Estado del mundo de F14 — energía de oscilaciones, disipación y resonancia. Datos puros, serializables y
 * deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio integra en SI: la posición del
 * carro x en m (desde la marca de equilibrio de la guía, positiva hacia el amortiguador), su velocidad en m/s, la masa
 * en kg, k en N/m, b en kg/s, la frecuencia del motor en Hz y la fase de la excéntrica SIEMPRE en radianes. Las lecturas
 * conservan la unidad del instrumento: m de la cámara de posición, N del sensor de fuerza, m/s de la velocidad derivada,
 * s del tiempo de asentamiento, kg/s del dial del amortiguador y, en la respuesta estacionaria, Hz del codificador y
 * grados del desfase.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F14ObjKind =
  | 'base' | 'rail' | 'glider' | 'spring' | 'damper' | 'motor' | 'eccentric' | 'stops' | 'cover' | 'camera' | 'card' | 'accel' | 'force' | 'logger';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F14Object {
  id: string;
  kind: F14ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Carro de 0,20 kg sobre la guía lineal. */
export interface GliderState {
  onRail: boolean;
  /** Posición (m) desde la marca de equilibrio y velocidad (m/s). */
  x: number;
  v: number;
  /** La mano lo sostiene desplazado (`hold` numera cada agarre: las lecturas estáticas lo guardan). */
  held: boolean;
  hold: number;
  /** El carro salió despedido de la guía (sin topes): accidente, puesto bloqueado. */
  crashed: boolean;
  /** Última suelta: desplazamiento (m), velocidad (m/s) e instante (s). */
  releaseAmp: number;
  releaseV: number;
  releaseT: number;
}

export interface DamperState {
  attached: boolean;
  /** Articulación montada al revés (F14-E01): la biela trabaja cruzada y frena una cuarta parte. */
  inverted: boolean;
  /** Valor del dial (kg/s). El coeficiente verdadero es dial × `scale` (pendiente de calibración). */
  dial: number;
  scale: number;
}

export interface DriverState {
  /** Biela de la excéntrica unida al anclaje del resorte. */
  coupled: boolean;
  /** Radio de la excéntrica (cm): amplitud del anclaje; F₀ = k·a. */
  ampCm: number;
  /** Frecuencia elegida en el mando graduado (Hz). */
  freqHz: number;
  /** Embrague del engranaje (sin él el motor gira pero la excéntrica no). */
  clutch: boolean;
  on: boolean;
  /** Fase de la excéntrica (rad, sin envolver) y factor de arranque 0…1 (rampa del embrague). */
  phase: number;
  drive: number;
  /** Instante del último cambio del forzado (s): arranque, embrague o frecuencia. */
  changedT: number;
  /** Golpes contra los topes con el motor forzando (tres disparan la protección). */
  drivenImpacts: number;
}

export interface StopsState {
  mounted: boolean;
  /** Recorrido total entre topes (m). */
  travel: number;
  /** Aflojados por un golpe fuerte (F14-E39) hasta volver a montarlos. */
  loose: boolean;
}

export interface CameraState {
  connected: boolean;
  /** Giro de la cámara respecto del eje de la guía (°). */
  tiltDeg: number;
  offset: number;
  scale: number;
  zeroed: boolean;
  calibrated: boolean;
  rangeIdx: number;
  rateHz: number;
  settleUntil: number;
  /** Tarjeta de calibración delante del carro (tapa la vista, F14-E25). */
  card: boolean;
}

export interface ForceSensorState {
  connected: boolean;
  zeroed: boolean;
  offsetN: number;
  settleUntil: number;
}

export interface Sample {
  t: number;
  x: number;
  /** Fase de la excéntrica (rad, sin envolver) en la muestra. */
  ph: number;
}

/** Un registro de la cámara de posición. */
export interface MotionRun {
  id: number;
  t0: number;
  t1: number;
  rateHz: number;
  rangeIdx: number;
  samples: Sample[];
  flags: string[];
  /** Desplazamiento de la suelta (m) y su instante relativo al inicio del registro (s), o null. */
  releaseAmp: number | null;
  releaseT: number | null;
  sub: number;
  trial: number;
  /** Amortiguador acoplado (y su dial), forzado activo, frecuencia y radio de la excéntrica al empezar. */
  damper: boolean;
  dial: number;
  driven: boolean;
  freqHz: number;
  ampCm: number;
}

export interface F14Setup {
  damper: boolean;
  dial: number;
  driven: boolean;
  freqHz: number;
  ampCm: number;
  rateHz: number;
  range: number;
  run: number;
  /** Solo docente: b verdadero (kg/s), k, m y ω₀ del oscilador. */
  trueB: number;
  trueK: number;
  trueM: number;
}

export type ReadingKindF14 = 'position' | 'force' | 'peak' | 'speed' | 'settle' | 'steady' | 'dial';

export interface ReadingF14 {
  id: string;
  trialId: string;
  kind: ReadingKindF14;
  instrumentId: string;
  value: number;
  unit: 'm' | 'N' | 'm/s' | 's' | 'kg/s';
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
  /** Número de cresta o de cruce dentro del registro. */
  index?: number;
  /** Instante (s, relativo al registro) de la cresta o del cruce; cruces por cero en el asentamiento. */
  aux?: number | null;
  run?: number;
  /** Agarre con que se tomó una lectura estática (null: carro suelto). */
  hold?: number | null;
  /** Respuesta estacionaria: frecuencia del codificador (Hz) y desfase de la posición respecto de la fuerza (°). */
  freq?: number | null;
  phase?: number | null;
  /** Dial del amortiguador cuando se tomó la lectura (kg/s). */
  dial?: number | null;
  damper?: boolean;
  setup?: Partial<F14Setup>;
  configVersion: number;
}

export interface SafetyStateF14 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F14Params {
  dtS: number;
  subSteps: number;
  /** 'CURRICULAR': oscilador ideal (sin aire ni ruido, dial exacto); 'REALISTIC': pérdidas y sensores reales. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  /** Masa del carro con el acelerómetro (kg) y constante del resorte (N/m). */
  m: number;
  k: number;
  /** Rozamiento viscoso del aire y de la guía (kg/s). */
  bAir: number;
  /** Dial del amortiguador (kg/s): máximo y paso. */
  dialMax: number;
  dialStep: number;
  /** Desvío del dial frente al b verdadero en modo realista (relativo). */
  dialSpread: number;
  /** Recorrido entre topes por defecto (m) y medio largo útil de la guía (m) antes del choque contra sus extremos. */
  travel: number;
  railHalf: number;
  /** Coeficiente de restitución contra los topes y velocidad (m/s) desde la cual el golpe afloja los topes. */
  restitution: number;
  hardImpactV: number;
  /** Excéntrica: radio máximo (cm); motor: frecuencia máxima del mando, máxima segura (Hz), rampa del embrague (s). */
  ampMaxCm: number;
  freqMax: number;
  freqSafe: number;
  rampS: number;
  /** Cámara: campos (±m), resolución por campo (m), ruido (m), estabilización (s), cero y escala sin calibrar. */
  camera: { ranges: number[]; resM: number[]; noiseM: number; settleS: number; offsetM: number; uncalScale: number };
  rates: number[];
  /** Sensor de fuerza: rango (N), resolución (N), ruido (N) y cero sin poner (N). */
  force: { rangeN: number; resN: number; noiseN: number; offsetN: number; settleS: number };
  dialResKgS: number;
  /** Separación aguja–escala del dial (cm) y arco por kg/s (cm): dan el paralaje. */
  dialGapCm: number;
  dialArcCm: number;
  /** Corrimiento del índice del codificador (°): S12. */
  encoderOffsetDeg: number;
  /** Deriva máxima de la base sin asegurar (cm). */
  driftMaxCm: number;
  noiseFactor: number;
  uB: { cameraM: number; forceN: number; dialKgS: number; encoderHz: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía desde la última suelta (J): la mano reinicia el balance. */
export interface EnergyLedger {
  e0: number;
  motorWork: number;
  damperHeat: number;
  airHeat: number;
  impactLoss: number;
}

export interface F14World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F14Params;
  mode: string;
  objects: Record<string, F14Object>;
  glider: GliderState;
  springAttached: boolean;
  damper: DamperState;
  driver: DriverState;
  stops: StopsState;
  coverClosed: boolean;
  baseSecured: boolean;
  driftCm: number;
  camera: CameraState;
  force: ForceSensorState;
  accelConnected: boolean;
  recording: number | null;
  runs: Record<number, MotionRun>;
  runOrder: number[];
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF14>;
  readingOrder: string[];
  safety: SafetyStateF14;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedger;
  /** Calor total disipado desde el inicio (J), por canal: el contador `thermalEnergy` de §9 (F14-E17). */
  thermal: { damper: number; air: number; impact: number };
  initialTotals: { massKg: number };
}
