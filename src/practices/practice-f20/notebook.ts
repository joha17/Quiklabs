/**
 * §12 — libreta de F20. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); mapa de la
 * protoboard (continuidad importada en una franja, a través del canal y entre los extremos de un bus; conclusión
 * escrita); serie (R aisladas, I dos veces, caídas y fuente importadas; R_eq, I predicha, ΣV y P escritas); paralelo
 * (I total, de cada rama y tensión importadas; R_eq, ΣI e I de rama predichas escritas); red mixta (R1…R8 aisladas,
 * R_eq de los bornes, R3 en el circuito, I total, caídas e I de la rama R7–R8 importadas; R_eq predicha, I predicha,
 * residuos de Kirchhoff escritos); falla (rama R7–R8 abierta y recuperada); cálculos con incertidumbre; opción
 * múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F20 = ['meterV', 'meterA', 'meterOhm', 'sensor', 'supply'] as const;
export type InstrumentF20 = (typeof INSTRUMENTS_F20)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Mapa de la placa: continuidad en una franja, a través del canal y entre los extremos de un bus; conclusión. */
export interface BoardRow {
  stripId: string | null;
  gapId: string | null;
  railId: string | null;
  rails: string;
}

/** Serie: Ra y Rb aisladas (Ω), corriente dos veces (mA), caídas en Ra y Rb (V) y la fuente (V); R_eq (Ω), I predicha (A), ΣV (V) y P (W) escritas. */
export interface SeriesRow {
  raId: string | null;
  rbId: string | null;
  iId: string | null;
  i2Id: string | null;
  v1Id: string | null;
  v2Id: string | null;
  vsId: string | null;
  req: string;
  iPred: string;
  sumV: string;
  p: string;
}

/** Paralelo: I total, I por Ra y por Rb (mA), tensión del paralelo (V); R_eq (Ω), I₁ + I₂ (A) e I de cada rama predicha (A). */
export interface ParallelRow {
  iTotId: string | null;
  i1Id: string | null;
  i2Id: string | null;
  vId: string | null;
  req: string;
  sumI: string;
  i1Pred: string;
  i2Pred: string;
}

export const NET_IDS_F20 = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'] as const;
export type NetIdF20 = (typeof NET_IDS_F20)[number];

/** Red mixta: R1…R8 aisladas, R_eq de los bornes, R3 en el circuito, I total, caídas, I de la rama R7–R8; cálculos escritos. */
export interface MixedRow {
  rIds: Record<NetIdF20, string | null>;
  reqId: string | null;
  r3InId: string | null;
  iTotId: string | null;
  vsId: string | null;
  v1Id: string | null;
  v234Id: string | null;
  v5Id: string | null;
  v678Id: string | null;
  i78Id: string | null;
  reqPred: string;
  iPred: string;
  /** Residuo de KCL en el nodo de R6 y R7–R8: I_total − V₆₇₈/R6 − I₇₈ (A). */
  kcl: string;
  /** Residuo de KVL de la malla de la fuente: V_s − (V₁ + V₂₃₄ + V₅ + V₆₇₈) (V). */
  kvl: string;
}

/** Falla: rama R7–R8 abierta (I total, I₇₈ y V₆₇₈) y recuperada (I total, I₇₈); R_eq con la rama abierta predicha (Ω). */
export interface FaultRow {
  iTotId: string | null;
  i78Id: string | null;
  v678Id: string | null;
  iTotRecId: string | null;
  i78RecId: string | null;
  reqOpen: string;
}

export const CALC_FIELDS_F20 = ['reqSeries', 'reqParallel', 'reqMixed', 'iMixed', 'kcl', 'kvl', 'pSupplied', 'pAbsorbed'] as const;
export type CalcFieldF20 = (typeof CALC_FIELDS_F20)[number];
export const CALC_UNIT_F20: Record<CalcFieldF20, string> = { reqSeries: 'Ω', reqParallel: 'Ω', reqMixed: 'Ω', iMixed: 'A', kcl: 'A', kvl: 'V', pSupplied: 'W', pAbsorbed: 'W' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F20: CalcFieldF20[] = ['reqSeries', 'reqParallel', 'reqMixed', 'iMixed'];

export const RAILS_F20 = ['continuous', 'split'] as const;
export const QUESTIONS_F20 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF20 = (typeof QUESTIONS_F20)[number];
/** Opción múltiple 1: ¿cómo se conecta un amperímetro? */
export const MCQ1_OPTIONS_F20 = ['series', 'parallel', 'either'] as const;
/** Opción múltiple 2: el óhmetro en las patas de R3 dentro de la red mide… */
export const MCQ2_OPTIONS_F20 = ['parallelPaths', 'r3only', 'higher'] as const;

export interface F20Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF20, InstrumentRow>;
  board: BoardRow;
  series: SeriesRow;
  parallel: ParallelRow;
  mixed: MixedRow;
  fault: FaultRow;
  calc: Record<CalcFieldF20, Entry>;
  mcq1: string;
  mcq2: string;
  contrastText: string;
  analysis: Record<QuestionF20, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const boardRow = (): BoardRow => ({ stripId: null, gapId: null, railId: null, rails: '' });
export const seriesRow = (): SeriesRow => ({ raId: null, rbId: null, iId: null, i2Id: null, v1Id: null, v2Id: null, vsId: null, req: '', iPred: '', sumV: '', p: '' });
export const parallelRow = (): ParallelRow => ({ iTotId: null, i1Id: null, i2Id: null, vId: null, req: '', sumI: '', i1Pred: '', i2Pred: '' });
export const mixedRow = (): MixedRow => ({
  rIds: Object.fromEntries(NET_IDS_F20.map((k) => [k, null])) as MixedRow['rIds'],
  reqId: null, r3InId: null, iTotId: null, vsId: null, v1Id: null, v234Id: null, v5Id: null, v678Id: null, i78Id: null, reqPred: '', iPred: '', kcl: '', kvl: '',
});
export const faultRow = (): FaultRow => ({ iTotId: null, i78Id: null, v678Id: null, iTotRecId: null, i78RecId: null, reqOpen: '' });

export function emptyF20Notebook(): F20Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F20.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F20Notebook['instruments'],
    board: boardRow(),
    series: seriesRow(),
    parallel: parallelRow(),
    mixed: mixedRow(),
    fault: faultRow(),
    calc: Object.fromEntries(CALC_FIELDS_F20.map((k) => [k, entry()])) as F20Notebook['calc'],
    mcq1: '',
    mcq2: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F20.map((q) => [q, ''])) as F20Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF20 = (nb: F20Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
