/**
 * §12 — libreta de F27. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); componentes (R, L con
 * su resistencia y C importadas del medidor LCR); barrido (por fila: frecuencia, Vpp de entrada y del resistor y fase
 * importados del osciloscopio; I_rms escrita); tres repeticiones de V_R en resonancia; transitorio (tres cursores
 * importados; T_d y α escritos); permutación (V_R en f₀ con L y C intercambiados); cálculos con incertidumbre;
 * opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F27 = ['lcr', 'scope', 'gen', 'dmm'] as const;
export type InstrumentF27 = (typeof INSTRUMENTS_F27)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Componentes medidos con el LCR (resistor, bobina con su R y capacitor). */
export interface CompRow {
  rId: string | null;
  lId: string | null;
  cId: string | null;
}

/** Una fila del barrido: frecuencia (osciloscopio o pantalla del generador), Vpp de entrada y del resistor, fase; I_rms (mA) escrita. */
export interface SweepRow {
  fId: string | null;
  vinId: string | null;
  vrId: string | null;
  phId: string | null;
  irms: string;
}

/** Transitorio: tres cursores sobre los picos del timbre de V_R; T_d (s) y α (1/s) escritos. */
export interface TransientRow {
  pIds: Array<string | null>;
  td: string;
  alpha: string;
}

export const CALC_FIELDS_F27 = ['f0Pred', 'f0Meas', 'qTh', 'qBw', 'qTr', 'irmsRes', 'pRes', 'pLow'] as const;
export type CalcFieldF27 = (typeof CALC_FIELDS_F27)[number];
export const CALC_UNIT_F27: Record<CalcFieldF27, string> = { f0Pred: '', f0Meas: 'Hz', qTh: '—', qBw: '—', qTr: '—', irmsRes: 'mA', pRes: 'mW', pLow: 'mW' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F27: CalcFieldF27[] = ['f0Pred', 'f0Meas', 'qBw'];
export const F0_UNITS_F27 = ['Hz', 'rad/s'] as const;

export const QUESTIONS_F27 = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;
export type QuestionF27 = (typeof QUESTIONS_F27)[number];
/** Opción múltiple 1: en resonancia, ¿cuál es la fase entre V_R y la entrada? */
export const MCQ1_OPTIONS_F27 = ['zero', 'lead90', 'lag90'] as const;
/** Opción múltiple 2: al intercambiar L y C de lugar en la serie, ¿qué pasa con f₀? */
export const MCQ2_OPTIONS_F27 = ['same', 'changes'] as const;
/** Opción múltiple 3: por encima de f₀ el circuito es… */
export const MCQ3_OPTIONS_F27 = ['inductive', 'capacitive', 'resistive'] as const;

export const SWEEP_ROWS = 9;
export const RES_REPEATS = 3;
export const PEAKS = 3;

export interface F27Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF27, InstrumentRow>;
  comp: CompRow;
  sweepRows: SweepRow[];
  resIds: Array<string | null>;
  transient: TransientRow;
  swapId: string | null;
  calc: Record<CalcFieldF27, Entry>;
  f0Unit: string;
  mcq1: string;
  mcq2: string;
  mcq3: string;
  contrastText: string;
  analysis: Record<QuestionF27, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const sweepRow = (): SweepRow => ({ fId: null, vinId: null, vrId: null, phId: null, irms: '' });
export const transientRow = (): TransientRow => ({ pIds: Array.from({ length: PEAKS }, () => null), td: '', alpha: '' });

export function emptyF27Notebook(): F27Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F27.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F27Notebook['instruments'],
    comp: { rId: null, lId: null, cId: null },
    sweepRows: Array.from({ length: SWEEP_ROWS }, sweepRow),
    resIds: Array.from({ length: RES_REPEATS }, () => null),
    transient: transientRow(),
    swapId: null,
    calc: Object.fromEntries(CALC_FIELDS_F27.map((k) => [k, entry()])) as F27Notebook['calc'],
    f0Unit: '',
    mcq1: '',
    mcq2: '',
    mcq3: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F27.map((q) => [q, ''])) as F27Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF27 = (nb: F27Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
