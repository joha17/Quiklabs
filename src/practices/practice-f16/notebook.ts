/**
 * §12 — libreta de F16. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (c del agua y
 * del vaso, sección de las barras, escritos); calibración (sonda en el hielo, termómetro y sonda en el baño de
 * referencia, masa del vaso importados; C_cal escrita); mezclas ×2 (masas del metal y del agua, T del agua, del metal
 * y de equilibrio importadas; metal elegido; ΔT, c y T_eq predicha escritas); conducción ×2 (posiciones y
 * temperaturas de dos termopares y un retardo importados; barra elegida; Δx, gradiente y flujo escritos); cálculos con
 * incertidumbre; opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F16 = ['balance', 'cylinder', 'thermo', 'probe', 'tc', 'logger', 'ruler'] as const;
export type InstrumentF16 = (typeof INSTRUMENTS_F16)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: c del agua y del material del vaso (J/(kg·K)) y sección de las barras (m²), escritos. */
export const SETUP_FIELDS_F16 = ['cWater', 'cCup', 'area'] as const;
export type SetupFieldF16 = (typeof SETUP_FIELDS_F16)[number];
export const SETUP_UNIT_F16: Record<SetupFieldF16, string> = { cWater: 'J/(kg·K)', cCup: 'J/(kg·K)', area: 'm²' };

/** Calibración: sonda 1 en el hielo tras el cero, termómetro de referencia y sonda 1 en el baño tras la pendiente, masa del vaso; C_cal (J/K). */
export interface CalibRow {
  iceId: string | null;
  refId: string | null;
  probeRefId: string | null;
  cupId: string | null;
  Ccal: string;
}

/** Mezcla: metal, masa del bloque, masa del agua, T del agua, T del metal y T de equilibrio; ΔT del agua y del metal (K), c (J/(kg·K)) y T_eq predicha (°C). */
export interface MixRow {
  metal: string;
  mmId: string | null;
  mwId: string | null;
  tw0Id: string | null;
  tm0Id: string | null;
  teqId: string | null;
  dTw: string;
  dTm: string;
  c: string;
  teqPred: string;
}

/** Conducción: barra, posiciones (regla) y temperaturas finales de dos termopares y el retardo del más lejano; Δx (m), dT/dx (K/m) y q̇ (W). */
export interface CondRow {
  bar: string;
  x1Id: string | null;
  x2Id: string | null;
  t1Id: string | null;
  t2Id: string | null;
  dId: string | null;
  dx: string;
  grad: string;
  q: string;
}

export const CALC_FIELDS_F16 = ['Ccal', 'cAl', 'cCu', 'qLoss', 'qAl', 'qCu', 'delayRatio'] as const;
export type CalcFieldF16 = (typeof CALC_FIELDS_F16)[number];
export const CALC_UNIT_F16: Record<CalcFieldF16, string> = { Ccal: 'J/K', cAl: 'J/(kg·K)', cCu: 'J/(kg·K)', qLoss: 'J', qAl: 'W', qCu: 'W', delayRatio: '—' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F16: CalcFieldF16[] = ['Ccal', 'cAl', 'cCu'];

export const METALS_F16 = ['al', 'cu'] as const;
export const BARS_F16 = ['barAl', 'barCu'] as const;
export const QUESTIONS_F16 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF16 = (typeof QUESTIONS_F16)[number];
/** Opción múltiple 1: ¿en qué sentido va el calor por la barra? */
export const MCQ1_OPTIONS_F16 = ['hotToCold', 'coldToHot', 'temperatureFlows'] as const;
/** Opción múltiple 2: el residual del balance (Q cedido − Q ganado) en el modo realista se debe a… */
export const MCQ2_OPTIONS_F16 = ['losses', 'perfect', 'water'] as const;
/** Opción múltiple 3: ¿dónde quedó la energía que no ganó el agua? */
export const MCQ3_OPTIONS_F16 = ['environment', 'destroyed', 'metal'] as const;

/** Calor específico tabulado (J/(kg·K)) y conductividad tabulada (W/(m·K)) que se dan en la guía. */
export const TABLE_C_F16: Record<string, number> = { al: 900, cu: 385 };
export const TABLE_K_F16: Record<string, number> = { barAl: 205, barCu: 401 };

export const MIX_ROWS = 2;
export const COND_ROWS = 2;

export interface F16Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF16, InstrumentRow>;
  setup: Record<SetupFieldF16, Entry>;
  calib: CalibRow;
  mixRows: MixRow[];
  condRows: CondRow[];
  calc: Record<CalcFieldF16, Entry>;
  mcq1: string;
  mcq2: string;
  mcq3: string;
  contrastText: string;
  analysis: Record<QuestionF16, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const calibRow = (): CalibRow => ({ iceId: null, refId: null, probeRefId: null, cupId: null, Ccal: '' });
export const mixRow = (): MixRow => ({ metal: '', mmId: null, mwId: null, tw0Id: null, tm0Id: null, teqId: null, dTw: '', dTm: '', c: '', teqPred: '' });
export const condRow = (): CondRow => ({ bar: '', x1Id: null, x2Id: null, t1Id: null, t2Id: null, dId: null, dx: '', grad: '', q: '' });

export function emptyF16Notebook(): F16Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F16.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F16Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F16.map((k) => [k, entry()])) as F16Notebook['setup'],
    calib: calibRow(),
    mixRows: Array.from({ length: MIX_ROWS }, mixRow),
    condRows: Array.from({ length: COND_ROWS }, condRow),
    calc: Object.fromEntries(CALC_FIELDS_F16.map((k) => [k, entry()])) as F16Notebook['calc'],
    mcq1: '',
    mcq2: '',
    mcq3: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F16.map((q) => [q, ''])) as F16Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF16 = (nb: F16Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
