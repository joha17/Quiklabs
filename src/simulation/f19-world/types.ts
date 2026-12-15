/**
 * Estado del mundo de F19 — corriente, resistencia y ley de Ohm. Datos puros, serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio resuelve el circuito en SI: V, A,
 * Ω, W, s; las temperaturas de los componentes en °C (las diferencias en K, que valen lo mismo; la radiación del
 * filamento usa la temperatura absoluta). Las lecturas conservan la unidad del instrumento: V, mA o A del multímetro
 * según el rango, Ω del óhmetro, V y A de las agujas de la fuente y °C del termopar.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F19ObjKind =
  | 'board' | 'supply' | 'tray' | 'resistor' | 'lamp' | 'meter' | 'reference' | 'thermocouple' | 'lead' | 'jumper';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F19Object {
  id: string;
  kind: F19ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Componentes que se insertan en la protoboard. */
export type CompId = 'r10' | 'r50' | 'r100' | 'lamp';
export const COMP_IDS: CompId[] = ['r10', 'r50', 'r100', 'lamp'];

export interface ComponentState {
  /** Patas en dos agujeros de la protoboard; null: en su pinza de la bandeja. */
  at: { a: string; b: string } | null;
  /** Valor rotulado (Ω, por el código de colores) y tolerancia (%). */
  nominal: number;
  tolPct: number;
  /** Resistencia verdadera a 20 °C (Ω) y coeficiente de temperatura α (1/K). */
  r20: number;
  alpha: number;
  /** Temperatura verdadera del cuerpo o del filamento (°C) y su variación en el último subpaso (K/s). */
  tC: number;
  dTdt: number;
  /** Potencia nominal (W): por encima se calienta más de lo previsto (F19-E14). */
  pMax: number;
  /** Resistencia multiplicada por este factor tras un recalentamiento (deriva permanente) e interrumpido si se quemó. */
  drift: number;
  burnt: boolean;
  /** Corriente (A, de a hacia b) y potencia (W) del último subpaso. */
  i: number;
  p: number;
}

/** Puntas: dos de la fuente, dos por multímetro y dos por puente. */
export type TipId = 'psP' | 'psN' | 'm1R' | 'm1K' | 'm2R' | 'm2K' | 'j1a' | 'j1b' | 'j2a' | 'j2b' | 'j3a' | 'j3b';
export const TIP_IDS: TipId[] = ['psP', 'psN', 'm1R', 'm1K', 'm2R', 'm2K', 'j1a', 'j1b', 'j2a', 'j2b', 'j3a', 'j3b'];

export interface SupplyState {
  vSet: number;
  iLim: number;
  out: boolean;
  /** Pata delantera desplegada: las agujas analógicas trabajan fuera de su posición de uso (F19-E26). */
  tilted: boolean;
  /** Resultado del último subpaso: modo (tensión o corriente constante), tensión en bornes (V) y corriente (A). */
  mode: 'CV' | 'CC' | 'OFF';
  vOut: number;
  iOut: number;
}

export type MeterId = 'm1' | 'm2';
export type MeterFn = 'OFF' | 'V' | 'A' | 'OHM';
/** Posiciones del selector: función y rango (V: 20 y 2 V; A: 2 A y 200 mA; Ω: 200 Ω y 2 kΩ). */
export const DIAL = ['OFF', 'V20', 'V2', 'A2', 'mA200', 'Ω200', 'Ω2k'] as const;
export type DialPos = (typeof DIAL)[number];

export interface MeterState {
  dial: DialPos;
  /** Factor de escala verdadero del conversor (sin calibrar ≠ 1) y si se calibró con el patrón. */
  gain: number;
  calibrated: boolean;
  /** REL: valor restado en Ω (cables) y en A (cero del conversor), y si se hizo. */
  relOhm: number;
  relA: number;
  zeroedOhm: boolean;
  zeroedA: boolean;
  /** Fusible de la entrada de mA (se funde por sobrecorriente: F19-E01). */
  fuseOk: boolean;
  /** Velocidad de la pantalla: rápida (0,2 s por lectura) o lenta (1 s, promedia). */
  rate: 'fast' | 'slow';
  /** Versión de configuración del instrumento (selector, REL, calibración, velocidad). */
  cfg: number;
  /** Compuerta en curso: inicio (s), integral de la magnitud, mínimo y máximo. */
  gateT0: number;
  gateSum: number;
  gateDt: number;
  gateMin: number;
  gateMax: number;
  /** Última pantalla: magnitud verdadera promediada (sin escala ni cero), inicio de su compuerta, si varió y si saturó la fuente. */
  shown: number | null;
  shownT0: number;
  shownSpread: number;
}

export interface ThermoState {
  on: boolean;
  /** Pinza del termopar: componente y lugar (cuerpo o pata), o null (colgando). */
  clip: CompId | null;
  spot: 'body' | 'leg';
  /** Temperatura de la unión (°C): sigue al punto medido con su constante de tiempo. */
  tJ: number;
  offsetC: number;
}

export type ReadingKindF19 = 'voltage' | 'current' | 'resistance' | 'supply' | 'temperature';

/** Montaje en el instante de una lectura (lo que la libreta y el docente necesitan para emparejar y verificar). */
export interface F19Setup {
  /** Componente cuyo circuito se mide (el que conduce la corriente de la fuente) o el que tocan las puntas. */
  comp: CompId | null;
  /** Componentes en la protoboard. */
  onBoard: CompId[];
  vSet: number;
  out: boolean;
  /** Punto de operación (cambia con la fuente o el circuito), serie y versión de configuración. */
  point: number;
  trial: number;
  /** Topología de medida: amperímetro en serie con el componente, voltímetro en paralelo con él, sin cortos. */
  topo: 'ok' | 'none' | 'ammeterParallel' | 'voltmeterSeries' | 'shorted';
  /** Solo docente: tensión y corriente verdaderas del componente y su temperatura. */
  trueV: number;
  trueI: number;
  tC: number;
}

export interface ReadingF19 {
  id: string;
  trialId: string;
  kind: ReadingKindF19;
  instrumentId: string;
  value: number;
  unit: 'V' | 'A' | 'mA' | 'Ω' | '°C';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  /** Qué se midió: el componente, 'continuity', 'strip', 'supply', 'reference', 'V' o 'I' de la fuente. */
  target?: string;
  /** Selector del multímetro (rango) al leer. */
  dial?: string;
  setup?: Partial<F19Setup>;
  configVersion: number;
}

export interface SafetyStateF19 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F19Params {
  dtS: number;
  /** Subpasos por paso cuando hay un filamento energizado (transitorio térmico rápido). */
  substeps: number;
  /** 'CURRICULAR': componentes al valor rotulado, sin α en los resistores ni errores de los instrumentos; 'REALISTIC': tolerancias, α, cero, escala y ruido. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  ambientC: number;
  /** Fuente: tensión máxima (V), límite de corriente por defecto y rango (A), resistencia de cada cable (Ω), clase de las agujas (fracción de fondo). */
  supply: { vMax: number; iLimDefault: number; iLimMin: number; iLimMax: number; leadOhm: number; needleV: number; needleA: number; needleRes: number; tiltBias: number; gapCm: number };
  /** Resistores: valores, tolerancia (%), potencia nominal (W), α realista (1/K), resistencia y capacidad térmicas, temperatura de deriva y de quemado (°C). */
  resistor: { values: number[]; tolPct: number; pMax: number; alpha: number; rth: number; cth: number; driftC: number; burnC: number };
  /** Lámpara de 6 V: R a 20 °C (Ω), α del tungsteno, temperatura de diseño a 6 V (°C), conducción (W/K), capacidad térmica (J/K). */
  lamp: { r20: number; alpha: number; hotC: number; vRated: number; iRated: number; kCond: number; cth: number };
  /** Multímetros: resistencia de entrada en V (Ω), derivaciones en A (Ω), corriente de prueba en Ω (A), cables (Ω), fusible de mA (A). */
  meter: { rinV: number; shuntA2: number; shuntmA: number; iOhm200: number; iOhm2k: number; leadOhm: number; fuseA: number; gainSpread: number; offA: number; noiseCounts: number; counts: number };
  /** Resistencia de contacto (Ω) normal y de un agujero flojo (mín., máx.). */
  contact: { ok: number; looseMin: number; looseMax: number };
  /** Patrón de tensión (V) y su resistencia interna (Ω). */
  ref: { v: number; r: number };
  /** Termopar: resolución (°C), cero sin ajustar (°C), constante de tiempo (s), fracción vista en la pata. */
  thermo: { resC: number; offsetC: number; tauS: number; legFrac: number };
  /** Puentes (Ω). */
  jumperOhm: number;
  noiseFactor: number;
  uB: { volt: number; amp: number; ohm: number; thermoC: number; supplyV: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía desde el inicio (J): lo que entrega la fuente se disipa en resistores, cables, puntas y filamento, o queda como calor sensible. */
export interface EnergyLedger {
  supplied: number;
  dissipated: number;
  /** Calor sensible almacenado en los componentes respecto de la sala (J) y calor que cedieron al ambiente (J). */
  stored: number;
  toRoom: number;
}

export interface F19World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F19Params;
  mode: string;
  objects: Record<string, F19Object>;
  comps: Record<CompId, ComponentState>;
  tips: Record<TipId, string | null>;
  supply: SupplyState;
  meters: Record<MeterId, MeterState>;
  thermo: ThermoState;
  /** Protoboard trabada a la mesada y su corrimiento (cm) si no lo está. */
  board: { secured: boolean; driftCm: number };
  /** Agujeros con contacto flojo (escenario o desgaste). */
  loose: string[];
  /** Punto de operación, serie (trial) y versión de configuración global. */
  point: number;
  trial: number;
  configVersion: number;
  /** Última vez que cambió el circuito o la fuente (s). */
  changedT: number;
  /** Primera configuración de cada instrumento por serie y función (F19-E32). */
  trialCfg: Record<string, number>;
  readings: Record<string, ReadingF19>;
  readingOrder: string[];
  safety: SafetyStateF19;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedger;
  /** Carga que pasó por la fuente (C): debe volver por el borne negativo (Kirchhoff). */
  charge: { out: number; back: number };
  initialTotals: { components: number };
}
