/**
 * §12 — libreta de F22. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (largo de la
 * varilla, vueltas y área de la espira, escritos); calibración (B del entrehierro con la sonda y largo de la placa con la
 * regla, importados); F contra I ×5 (con una fila de corriente invertida); F contra L ×4; F contra B ×4 (lecturas de
 * corriente, balanza y campo importadas; F escrita en N); varilla en el electroimán ×5 ángulos (ángulo, corriente y
 * fuerza importados; sen θ y F predicha escritas); espira ×3 ángulos (ángulo, corriente y torque importados; sen θ y τ
 * predicho escritos); cálculos con incertidumbre; opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F22 = ['ammeter', 'balance', 'tesla', 'fsensor', 'ruler', 'stage'] as const;
export type InstrumentF22 = (typeof INSTRUMENTS_F22)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: largo de la varilla dentro del campo (m), vueltas de la espira y su área (m²), escritos. */
export const SETUP_FIELDS_F22 = ['rodL', 'loopN', 'loopA'] as const;
export type SetupFieldF22 = (typeof SETUP_FIELDS_F22)[number];
export const SETUP_UNIT_F22: Record<SetupFieldF22, string> = { rodL: 'm', loopN: '—', loopA: 'm²' };

/** Calibración: campo del entrehierro de la balanza (sonda) y largo del conductor de la placa de la serie de corriente (regla). */
export interface CalibRow {
  bId: string | null;
  lId: string | null;
}

/** F contra I: corriente y lectura de la balanza (tarada sin corriente) importadas; F (N) escrita. */
export interface CurrentRow {
  iId: string | null;
  mId: string | null;
  F: string;
}

/** F contra L: largo de la placa (regla), corriente y balanza importados; L (m) y F (N) escritos. */
export interface LengthRow {
  lId: string | null;
  iId: string | null;
  mId: string | null;
  L: string;
  F: string;
}

/** F contra B: campo del entrehierro (sonda), corriente y balanza importados; F (N) escrita. */
export interface FieldRow {
  bId: string | null;
  iId: string | null;
  mId: string | null;
  F: string;
}

/** Varilla: ángulo del goniómetro, corriente y fuerza importados; sen θ y F predicha (N) escritas. */
export interface AngleRow {
  aId: string | null;
  iId: string | null;
  fId: string | null;
  sin: string;
  Fpred: string;
}

/** Espira: ángulo entre la normal y B, corriente y torque importados; sen θ y τ predicho (N·m) escritos. */
export interface TorqueRow {
  aId: string | null;
  iId: string | null;
  tId: string | null;
  sin: string;
  tPred: string;
}

export const CALC_FIELDS_F22 = ['kFI', 'Bbal', 'kFL', 'kFB', 'kRod', 'kLoop'] as const;
export type CalcFieldF22 = (typeof CALC_FIELDS_F22)[number];
export const CALC_UNIT_F22: Record<CalcFieldF22, string> = { kFI: 'N/A', Bbal: 'T', kFL: 'N/m', kFB: 'N/T', kRod: 'N', kLoop: 'N·m' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F22: CalcFieldF22[] = ['kFI', 'Bbal', 'kRod', 'kLoop'];

export const QUESTIONS_F22 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF22 = (typeof QUESTIONS_F22)[number];
/** Opción múltiple 1: al invertir el sentido de la corriente, ¿qué le pasa a la fuerza sobre el conductor? */
export const MCQ1_OPTIONS_F22 = ['flips', 'same', 'zero'] as const;
/** Opción múltiple 2: ¿cuándo es máximo el torque sobre la espira? */
export const MCQ2_OPTIONS_F22 = ['normalPerp', 'normalParallel', 'never'] as const;

export const CURRENT_ROWS = 5;
export const LENGTH_ROWS = 4;
export const FIELD_ROWS = 4;
export const ANGLE_ROWS = 5;
export const TORQUE_ROWS = 3;

export interface F22Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF22, InstrumentRow>;
  setup: Record<SetupFieldF22, Entry>;
  calib: CalibRow;
  currentRows: CurrentRow[];
  lengthRows: LengthRow[];
  fieldRows: FieldRow[];
  /** Campo del electroimán medido con la sonda para la varilla y para la espira. */
  rodB: string | null;
  loopB: string | null;
  angleRows: AngleRow[];
  torqueRows: TorqueRow[];
  calc: Record<CalcFieldF22, Entry>;
  mcq1: string;
  mcq2: string;
  contrastText: string;
  analysis: Record<QuestionF22, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const currentRow = (): CurrentRow => ({ iId: null, mId: null, F: '' });
export const lengthRow = (): LengthRow => ({ lId: null, iId: null, mId: null, L: '', F: '' });
export const fieldRow = (): FieldRow => ({ bId: null, iId: null, mId: null, F: '' });
export const angleRow = (): AngleRow => ({ aId: null, iId: null, fId: null, sin: '', Fpred: '' });
export const torqueRow = (): TorqueRow => ({ aId: null, iId: null, tId: null, sin: '', tPred: '' });

export function emptyF22Notebook(): F22Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F22.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F22Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F22.map((k) => [k, entry()])) as F22Notebook['setup'],
    calib: { bId: null, lId: null },
    currentRows: Array.from({ length: CURRENT_ROWS }, currentRow),
    lengthRows: Array.from({ length: LENGTH_ROWS }, lengthRow),
    fieldRows: Array.from({ length: FIELD_ROWS }, fieldRow),
    rodB: null,
    loopB: null,
    angleRows: Array.from({ length: ANGLE_ROWS }, angleRow),
    torqueRows: Array.from({ length: TORQUE_ROWS }, torqueRow),
    calc: Object.fromEntries(CALC_FIELDS_F22.map((k) => [k, entry()])) as F22Notebook['calc'],
    mcq1: '',
    mcq2: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F22.map((q) => [q, ''])) as F22Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF22 = (nb: F22Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
