/**
 * Estado del mundo de F29 — óptica geométrica: reflexión, refracción y espejos. Datos puros, serializables y
 * deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm; z física vertical = eje Y de Three.js). El
 * trazador de rayos trabaja en el plano horizontal de la mesa de rayos (x, y en cm) y en el plano meridional del banco
 * de espejos (u a lo largo del eje desde el polo, v altura, en cm). Los ángulos se guardan en GRADOS, como se leen en
 * el transportador; la potencia del haz en µW; la longitud de onda en nm. Las lecturas conservan la unidad del
 * instrumento: ° del transportador, µW del fotómetro, cm de la regla del banco y mm de la escala de la pantalla.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F29ObjKind =
  | 'lamp' | 'platform' | 'planeMirror' | 'block' | 'detector' | 'meter' | 'bench' | 'objectLamp' | 'mirrorHolder' | 'sphericalMirror' | 'screen' | 'lens' | 'case';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F29Object {
  id: string;
  kind: F29ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Filtro de la fuente de rayos: sin filtro (luz blanca, banda ancha) o rojo, verde y azul (bandas calibradas). */
export type FilterColor = 'none' | 'red' | 'green' | 'blue';
export type SlitKind = 'single' | 'multi';

/** Fuente de rayos (caja de luz con rendija, filtro y tornillo de puntería lateral). */
export interface LampState {
  on: boolean;
  slit: SlitKind;
  filter: FilterColor;
  /** Corrimiento lateral del haz respecto del eje de la plataforma (cm): lo corrige el tornillo de puntería. */
  aimCm: number;
  /** Emisión cortada por el interbloqueo (fuente levantada encendida, F29-E33). */
  interlocked: boolean;
}

/** Lo que se pone sobre la plataforma giratoria. */
export type PlatformItem = 'none' | 'mirror' | 'block';
/** Bloque semicircular: cara plana hacia la fuente (aire → vidrio) o cara curva hacia la fuente (vidrio → aire en la plana). */
export type BlockOrientation = 'flat' | 'curved';

export interface PlatformState {
  /** Giro del disco transportador (°, antihorario visto desde arriba). Su línea 0° es la normal de referencia. */
  angleDeg: number;
  locked: boolean;
  settleUntil: number;
  item: PlatformItem;
  orient: BlockOrientation;
  /** Tornillo que sujeta el elemento al disco. */
  screwed: boolean;
  /** Giro del elemento respecto de la línea 0° del disco (°) y corrimientos tangencial y normal de su centro (cm). */
  skewDeg: number;
  offT: number;
  offN: number;
}

export interface DetectorState {
  on: boolean;
  connected: boolean;
  /** Ángulo del brazo del fotómetro alrededor de la plataforma (°, marco de la sala: 0 = +x, 180 = hacia la fuente). */
  psiDeg: number;
  /** Ventana mirando hacia afuera (sensor invertido, F29-E04). */
  reversed: boolean;
  range: 'high' | 'low';
  /** Cero hecho en el rango actual (con su corrimiento propio) y lo que el cero quitó por error (µW). */
  zeroedRange: 'high' | 'low' | null;
  zeroBias: number;
  /** Corrimiento electrónico propio de cada rango (µW) y luz ambiente que entra sin cero (µW). */
  offsetHigh: number;
  offsetLow: number;
  settleUntil: number;
}

export type CarriageId = 'object' | 'mirror' | 'screen';

export interface CarriageState {
  /** Posición del índice del carro sobre la regla del banco (cm desde el cero del banco). */
  s: number;
  clamped: boolean;
}

export type BenchMount = 'none' | 'concave' | 'convex';

export interface MirrorBenchState {
  carriages: Record<CarriageId, CarriageState>;
  mounted: BenchMount;
  /** Diafragma del espejo: pequeño (paraxial) o grande (aberración esférica visible). */
  aperture: 'small' | 'large';
  objLampOn: boolean;
  /** Vibración del banco tras un golpe de carro: hasta este instante la imagen tiembla (s). */
  vibUntil: number;
  settleUntil: number;
}

export type ReadingKindF29 = 'angle' | 'critical' | 'intensity' | 'ruler' | 'image';
export type BeamName = 'incident' | 'reflected' | 'refracted';

export interface F29Setup {
  /** Giro del disco (°), elemento, orientación del bloque, filtro, rendija, puntería y montaje del elemento. */
  phi: number;
  item: PlatformItem;
  orient: BlockOrientation;
  filter: FilterColor;
  slit: SlitKind;
  aimCm: number;
  offT: number;
  offN: number;
  skewDeg: number;
  /** Fotómetro: ángulo del brazo y rango. */
  psi: number;
  range: 'high' | 'low';
  /** Banco de espejos: posiciones de los carros (cm), espejo montado y diafragma. */
  sObj: number;
  sMir: number;
  sScr: number;
  mounted: BenchMount;
  aperture: 'small' | 'large';
  /** Solo docente: índice verdadero del bloque para el filtro y focal verdadera del espejo montado. */
  trueN: number;
  trueF: number;
}

export interface ReadingF29 {
  id: string;
  trialId: string;
  kind: ReadingKindF29;
  instrumentId: string;
  value: number;
  unit: '°' | 'µW' | 'cm' | 'mm';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  /** Haz leído (incidente, reflejado o refractado), carro leído (object, mirror, screen) o 'image'. */
  target?: string;
  /** Referencia del transportador ('normal' o 'surface'). */
  ref?: string;
  /** Desenfoque de la imagen (mm) o factor de rango del fotómetro. */
  aux?: number | null;
  setup?: Partial<F29Setup>;
  configVersion: number;
}

export interface SafetyStateF29 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F29Params {
  dtS: number;
  /** 'CURRICULAR': n = 1,500 en verde, espejos ideales, sin ruido; 'REALISTIC': tolerancias del equipo, pérdidas y ruido. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  /** Bloque semicircular: radio (cm), Cauchy n = A + B/λ² (B en µm²), dispersión del lote (±) y absorción (1/cm). */
  block: { R: number; A: number; B: number; spread: number; alpha: number; material: string };
  /** Espejo plano: largo (cm) y reflectancia. */
  planeMirror: { len: number; refl: number };
  /** Disco: radio de lectura (cm), resolución (°), separación haz–escala (cm, paralaje), asentamiento (s). */
  disc: { R: number; resDeg: number; gapCm: number; settleS: number; noiseDeg: number };
  /** Fuente: potencia por filtro (µW en el detector), longitud de onda (nm), separación de la rendija múltiple (cm). */
  lamp: { power: Record<FilterColor, number>; lambda: Record<FilterColor, number>; multiSep: number; divergenceDeg: number };
  /** Fotómetro: rangos (µW), resoluciones, ruido (µW), luz ambiente (µW), corrimientos por rango, aceptancia (°), asentamiento (s). */
  detector: { maxHigh: number; maxLow: number; resHigh: number; resLow: number; noise: number; ambient: number; offsetHigh: number; offsetLow: number; acceptDeg: number; settleS: number };
  /** Banco de espejos: radio del cóncavo y del convexo (cm), dispersión (±), polo delante del índice (cm), diafragmas (radio, cm), objeto (mm), umbral de nitidez (mm). */
  bench: { Rconcave: number; Rconvex: number; spread: number; poleOff: number; apSmall: number; apLarge: number; objMm: number; sharpMm: number; resRuler: number; gapCm: number; settleS: number; refl: number };
  noiseFactor: number;
  uB: { angleDeg: number; rulerCm: number; intensityRel: number; imageMm: number };
  calibration: Record<string, CalibrationStatus>;
}

export interface F29World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F29Params;
  mode: string;
  objects: Record<string, F29Object>;
  lamp: LampState;
  platform: PlatformState;
  detector: DetectorState;
  bench: MirrorBenchState;
  /** Elementos dañados por una caída (F29-E13): espejo rayado o bloque desportillado. */
  damaged: Record<string, boolean>;
  /** Verdades del lote: coeficiente A del bloque y radios de los espejos (cm). */
  truth: { blockA: number; Rconcave: number; Rconvex: number; mirrorRefl: number };
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF29>;
  readingOrder: string[];
  safety: SafetyStateF29;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  /** Libro de potencia del último trazado (µW): entrada = salida + absorbida + bloqueada + descartada. */
  power: { input: number; out: number; absorbed: number; blocked: number; dropped: number };
  initialTotals: { pieces: number };
}
