/**
 * §12 — libreta de F26. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); componentes (C, L,
 * R de la bobina y tensión inicial del capacitor, importadas del multímetro LCR); ensayos ×3 (período, pico de v_C y
 * pico de corriente importados; f e I escritas); decaimiento (cuatro picos de v_C importados); cuarto de período (v_C e
 * i importados; U_C y U_L escritas); cálculos con incertidumbre y unidad; opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Unidad elegida (vacía si no se declaró). */
  unit: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F26 = ['dmm', 'scope', 'clamp', 'supply'] as const;
export type InstrumentF26 = (typeof INSTRUMENTS_F26)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Componentes: C (µF), L (mH) y R de la bobina (Ω) del multímetro LCR, y la tensión de carga V₀ (V). */
export interface CompRow {
  cId: string | null;
  lId: string | null;
  rId: string | null;
  v0Id: string | null;
}

/** Ensayo: período (s), primer pico de v_C (V) y primer pico de corriente (V del CH2) importados; f (Hz) e I (A) escritas. */
export interface TrialRow {
  periodId: string | null;
  vpkId: string | null;
  ipkId: string | null;
  f: string;
  I: string;
}

/** Decaimiento: cuatro picos sucesivos de v_C del mismo registro. */
export interface DecayRow {
  pkIds: Array<string | null>;
}

/** Cuarto de período tras el primer pico: v_C y corriente (CH2) importados; U_C y U_L (mJ) escritas. */
export interface QuarterRow {
  vId: string | null;
  iId: string | null;
  UC: string;
  UL: string;
}

export const CALC_FIELDS_F26 = ['f0pred', 'fMeas', 'diff', 'U0', 'ULq', 'Reff'] as const;
export type CalcFieldF26 = (typeof CALC_FIELDS_F26)[number];
/** Unidades que se pueden elegir en cada cálculo y su factor a SI. */
export const CALC_UNITS_F26: Record<CalcFieldF26, Record<string, number>> = {
  f0pred: { Hz: 1, kHz: 1000 },
  fMeas: { Hz: 1, kHz: 1000 },
  diff: { '%': 1 },
  U0: { J: 1, mJ: 1e-3, 'µJ': 1e-6 },
  ULq: { J: 1, mJ: 1e-3, 'µJ': 1e-6 },
  Reff: { 'Ω': 1, 'kΩ': 1000, 'mΩ': 1e-3 },
};
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F26: CalcFieldF26[] = ['f0pred', 'fMeas', 'U0', 'Reff'];

export const QUESTIONS_F26 = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;
export type QuestionF26 = (typeof QUESTIONS_F26)[number];
/** Opción múltiple 1: desfase entre i y v_C. */
export const MCQ1_OPTIONS_F26 = ['90', '0', '180'] as const;
/** Opción múltiple 2: si C se cuadruplica, f… */
export const MCQ2_OPTIONS_F26 = ['half', 'quarter', 'double'] as const;
/** Opción múltiple 3: con R > 0, la energía total… */
export const MCQ3_OPTIONS_F26 = ['decreases', 'constant', 'increases'] as const;

export const TRIAL_ROWS = 3;
export const DECAY_PEAKS = 4;

export interface F26Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF26, InstrumentRow>;
  comp: CompRow;
  trials: TrialRow[];
  decay: DecayRow;
  quarter: QuarterRow;
  calc: Record<CalcFieldF26, Entry>;
  mcq1: string;
  mcq2: string;
  mcq3: string;
  contrastText: string;
  analysis: Record<QuestionF26, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', unit: '', readingId: null });
export const compRow = (): CompRow => ({ cId: null, lId: null, rId: null, v0Id: null });
export const trialRow = (): TrialRow => ({ periodId: null, vpkId: null, ipkId: null, f: '', I: '' });
export const decayRow = (): DecayRow => ({ pkIds: Array.from({ length: DECAY_PEAKS }, () => null) });
export const quarterRow = (): QuarterRow => ({ vId: null, iId: null, UC: '', UL: '' });

export function emptyF26Notebook(): F26Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F26.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F26Notebook['instruments'],
    comp: compRow(),
    trials: Array.from({ length: TRIAL_ROWS }, trialRow),
    decay: decayRow(),
    quarter: quarterRow(),
    calc: Object.fromEntries(CALC_FIELDS_F26.map((k) => [k, entry()])) as F26Notebook['calc'],
    mcq1: '',
    mcq2: '',
    mcq3: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F26.map((q) => [q, ''])) as F26Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF26 = (nb: F26Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
