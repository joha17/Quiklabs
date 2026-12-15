/**
 * Estado del mundo de F20 — circuitos de corriente directa en protoboard: serie, paralelo y mixtos. Datos puros,
 * serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio calcula en SI: V, A, Ω, W, J, s
 * y °C para la temperatura de los componentes (las diferencias en K, que valen lo mismo). Las lecturas conservan la
 * unidad del instrumento: V del voltímetro, mA del amperímetro y de los sensores de corriente, Ω del óhmetro, V y A de
 * los medidores analógicos de la fuente.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F20ObjKind =
  | 'board' | 'resistor' | 'jumper' | 'switch' | 'bulb' | 'supply' | 'meter' | 'sensor' | 'tray' | 'sheet';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F20Object {
  id: string;
  kind: F20ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Agujero de la protoboard: fila (a–j franjas; P/N buses de arriba, p/n de abajo) y columna 1…60, p. ej. «c12». */
export type HoleId = string;

/** Extremo de una pieza: agujero donde está (null = fuera de la placa) y si está empujado hasta el fondo. */
export interface Terminal {
  hole: HoleId | null;
  seated: boolean;
}

export type PartKind = 'resistor' | 'jumper' | 'switch' | 'bulb' | 'sensor';

/** Pieza de dos terminales (`a`, `b`): resistores, puentes, interruptor, bombillo y las puntas de los sensores. */
export interface PartState {
  id: string;
  kind: PartKind;
  /** Valor nominal (Ω, marcado con bandas) y verdadero a 25 °C (con la tolerancia del lote). */
  nominal: number;
  rTrue: number;
  /** Potencia nominal (W). */
  ratingW: number;
  /** Temperatura del cuerpo (°C) y del filamento normalizada (bombillo, 0…1+). */
  tempC: number;
  /** Quemado por sobrecalentamiento: abre el circuito (F20-E19). */
  burnt: boolean;
  a: Terminal;
  b: Terminal;
  /** Interruptor cerrado. */
  closed: boolean;
  /** Bombillo: estado térmico del filamento (P/P_nom con retardo). */
  filament: number;
  /** Repuestos que quedan en la bandeja para reemplazar un componente quemado. */
  spares: number;
}

export type ProbeTarget = HoleId | `${string}:${'a' | 'b'}` | null;

export type MeterMode = 'OFF' | 'V' | 'A' | 'OHM';

export interface MeterState {
  mode: MeterMode;
  /** Índice de rango dentro del modo (0 = el más sensible). */
  rangeIdx: number;
  /** Punta roja (V/Ω/mA) y negra (COM): agujero, pata de una pieza («ra:a») o enfundada (null). */
  red: ProbeTarget;
  black: ProbeTarget;
  /** Resistencia de las puntas descontada con REL (Ω). */
  relOhm: number;
  relDone: boolean;
  /** Fusible de la entrada de corriente. */
  fuseOk: boolean;
  /** Tiempo acumulado sobre la corriente de fusión (s). */
  fuseHeat: number;
  settleUntil: number;
}

export type SensorId = 'cs1' | 'cs2';

/** Sensor de corriente en línea (derivador de 0,1 Ω y conversor), con pantalla y dos puntas flexibles. */
export interface CurrentSensorState {
  offsetA: number;
  scale: number;
  zeroed: boolean;
  calibrated: boolean;
  /** Frecuencia de muestreo (Hz), instante y valor de la última muestra (A). */
  rateHz: number;
  sampleT: number;
  sampleA: number;
  /** Versión del circuito con que se tomó la última muestra. */
  sampleCfg: number;
  settleUntil: number;
}

export interface SupplyState {
  /** Consigna de tensión (V) y límite de corriente (A). */
  setV: number;
  limitA: number;
  on: boolean;
  /** Bornes: positivo (rojo) y negativo (negro); punta en un agujero o colgada en la fuente (null). */
  pos: HoleId | null;
  neg: HoleId | null;
  /** Modo limitado en corriente (CC) en el último paso, protección disparada y tiempo en cortocircuito (s). */
  cc: boolean;
  tripped: boolean;
  shortS: number;
  /** Últimos agujeros de los bornes (para reconocer «los bornes de la red» con la fuente retirada). */
  lastPos: HoleId | null;
  lastNeg: HoleId | null;
}

/** Solución eléctrica del último paso (lo que «está pasando» en el banco). */
export interface CircuitState {
  /** Tensión de cada nodo (V) respecto del borne negativo (o el primer nodo si no hay fuente). */
  v: Record<string, number>;
  /** Corriente por cada elemento de a → b (A). */
  i: Record<string, number>;
  /** Corriente de la fuente (A, positiva cuando entrega) y tensión en sus bornes (V). */
  supplyA: number;
  supplyV: number;
  /** Potencias del último paso (W): entregada por la fuente y disipada por todo lo demás. */
  pSupplied: number;
  pDissipated: number;
  floating: string[];
  singular: boolean;
  /** Firma de la topología de cargas (para agrupar lecturas por ensayo). */
  sig: string;
}

export type ReadingKindF20 = 'voltage' | 'current' | 'resistance' | 'supplyV' | 'supplyA';

/** Montaje al tomar una lectura: lo que la libreta y la rúbrica necesitan para saber qué se midió. */
export interface F20Setup {
  /** Firma de la topología de cargas, consigna de la fuente y si estaba encendida y conectada. */
  sig: string;
  setV: number;
  supplyOn: boolean;
  supplyConnected: boolean;
  /** Piezas cuyos dos extremos coinciden con los nodos de las puntas (V y Ω). */
  across: string[];
  /** Resistores (y bombillo) que llevan la misma corriente que el amperímetro o sensor; `total`: la de la fuente. */
  series: string[];
  total: boolean;
  /** Nodos de las puntas (rojo, negro) y agujeros cuando están en la placa. */
  nodes: string[];
  holes: Array<HoleId | null>;
  /** Piezas en la placa con un extremo abierto (rama abierta). */
  open: string[];
  /** Ω: la medida es de los bornes de la red (donde estuvo la fuente) o de una pieza fuera del circuito. */
  network: boolean;
  isolated: boolean;
  /** Red mixta: la del esquema, la del esquema con la rama R7–R8 abierta, nodos unidos de más, distinta o sin armar. */
  net: 'ok' | 'open78' | 'merged' | 'differs' | 'none';
}

export interface ReadingF20 {
  id: string;
  trialId: string;
  kind: ReadingKindF20;
  instrumentId: string;
  value: number;
  unit: 'V' | 'mA' | 'Ω' | 'A';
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
  setup: F20Setup;
  configVersion: number;
}

export interface SafetyStateF20 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F20Params {
  dtS: number;
  /** 'CURRICULAR': resistores exactos, sin contactos ni ruido, instrumentos casi ideales; 'REALISTIC': tolerancias, contactos, cargas de los instrumentos y ruido. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  /** Fuente: tensión máxima (V), consigna y límite iniciales, resistencia interna (Ω), protección de corto. */
  supply: { vMax: number; vInit: number; limitInit: number; limitMin: number; limitMax: number; rInt: number; shortV: number; tripS: number; meterVFull: number; meterAFull: number; meterVRes: number; meterARes: number; gapCm: number; scaleCm: number };
  /** Multímetro: rangos (V, A, Ω), resoluciones, entrada del voltímetro, carga del amperímetro, puntas, exactitud, fusible. */
  meter: {
    vRanges: number[]; vRes: number[]; vIn: number;
    aRanges: number[]; aRes: number[]; aBurden: number[];
    ohmRanges: number[]; ohmRes: number[]; ohmTestA: number; ohmMaxV: number;
    probeOhm: number; accV: [number, number]; accA: [number, number]; accOhm: [number, number];
    settleS: number; fuseA: number; fuseS: number; beepOhm: number;
  };
  /** Sensores de corriente: derivador (Ω), rango (A), resolución (A), cero sin hacer (A), escala sin calibrar, ruido (A), frecuencias (Hz). */
  sensor: { shunt: number; rangeA: number; resA: number; offsetA: number; uncalScale: number; noiseA: number; rates: number[]; settleS: number; calMinA: number };
  /** Resistores: tolerancia del lote, coeficiente térmico (1/K), potencia nominal (W), resistencia térmica (K/W), τ (s), alarma y quemado (°C). */
  resistor: { tolerance: number; tempco: number; ratingW: number; rthKW: number; tauS: number; hotC: number; burnC: number };
  /** Bombillo 6 V / 60 mA: resistencia en frío y en caliente (Ω), potencia nominal (W) y τ del filamento (s). */
  bulb: { rCold: number; rHot: number; pNom: number; tauS: number };
  /** Puentes y contactos (Ω); contacto con la placa suelta (Ω) y corrimiento por empuje (cm). */
  rJumper: number;
  rContact: number;
  rContactLoose: number;
  pushDriftCm: number;
  ambientC: number;
  noiseFactor: number;
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía desde el inicio (J): entregada por la fuente = disipada en cargas, cables, contactos e instrumentos. */
export interface EnergyLedger {
  supplied: number;
  dissipated: number;
}

export interface F20World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F20Params;
  mode: string;
  objects: Record<string, F20Object>;
  parts: Record<string, PartState>;
  supply: SupplyState;
  meter: MeterState;
  sensors: Record<SensorId, CurrentSensorState>;
  board: { secured: boolean; driftCm: number; splitRails: boolean };
  circuit: CircuitState;
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF20>;
  readingOrder: string[];
  safety: SafetyStateF20;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedger;
  initialTotals: { parts: number };
}
