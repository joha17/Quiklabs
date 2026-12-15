/**
 * §12 — libreta de F30. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); alineación (dos
 * lecturas del punto del haz importadas); rendija simple ×2 (ancho del tambor, distancia, λ y mínimos ±m importados;
 * m, semidistancia y y a escritos con unidad); doble rendija ×3 (etiqueta del par, distancia, λ y máximos ±n
 * importados; n, interfranja y d escritos); serie en distancia ×4 (distancia y máximos ±n importados; interfranja
 * escrita); cálculos con incertidumbre y unidad; opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Unidad elegida para las longitudes (nm, µm, mm, m); vacía en las magnitudes sin dimensión. */
  unit: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F30 = ['laser', 'micrometer', 'slide', 'tape', 'stage', 'meter'] as const;
export type InstrumentF30 = (typeof INSTRUMENTS_F30)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Unidades de longitud que acepta la libreta. */
export const LENGTH_UNITS_F30 = ['nm', 'µm', 'mm', 'm'] as const;
export const UNIT_TO_M_F30: Record<string, number> = { nm: 1e-9, 'µm': 1e-6, um: 1e-6, mm: 1e-3, cm: 1e-2, m: 1 };

/** Alineación: punto del haz cerca y lejos con el portamuestras vacío. */
export interface AlignRow {
  nearId: string | null;
  farId: string | null;
}

/** Rendija simple: ancho del tambor, D, λ, mínimo +m y −m; orden m, semidistancia y (mm) y ancho a calculado. */
export interface SingleRow {
  wId: string | null;
  dId: string | null;
  lId: string | null;
  plusId: string | null;
  minusId: string | null;
  m: string;
  y: string;
  a: string;
  aUnit: string;
}

/** Doble rendija: etiqueta del par, D, λ, máximo +n y −n; orden n, interfranja Δy (mm) y separación d calculada. */
export interface DoubleRow {
  pId: string | null;
  dId: string | null;
  lId: string | null;
  plusId: string | null;
  minusId: string | null;
  n: string;
  dy: string;
  d: string;
  dUnit: string;
}

/** Serie en distancia (par P1, rojo): D y máximos ±n; interfranja Δy (mm). */
export interface DistRow {
  dId: string | null;
  plusId: string | null;
  minusId: string | null;
  n: string;
  dy: string;
}

export const CALC_FIELDS_F30 = ['a1', 'a2', 'ratio', 'dP1', 'dP2', 'slope', 'dFit', 'lambdaRatio', 'fresnel'] as const;
export type CalcFieldF30 = (typeof CALC_FIELDS_F30)[number];
/** Celdas de longitud (exigen unidad) y su unidad de referencia en SI. */
export const LENGTH_CALC_F30: CalcFieldF30[] = ['a1', 'a2', 'dP1', 'dP2', 'dFit'];
export const CALC_UNIT_F30: Record<CalcFieldF30, string> = { a1: 'm', a2: 'm', ratio: '—', dP1: 'm', dP2: 'm', slope: 'mm/m', dFit: 'm', lambdaRatio: '—', fresnel: '—' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F30: CalcFieldF30[] = ['a1', 'dP1', 'dFit'];

export const QUESTIONS_F30 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF30 = (typeof QUESTIONS_F30)[number];
/** Opción múltiple 1: al cerrar la rendija, ¿qué le pasa a la mancha central? */
export const MCQ1_OPTIONS_F30 = ['widens', 'narrows', 'same'] as const;
/** Opción múltiple 2: si se duplica la separación d, ¿qué pasa con la interfranja? */
export const MCQ2_OPTIONS_F30 = ['halves', 'doubles', 'same'] as const;
/** Opción múltiple 3: dos láseres independientes iluminando cada rendija, ¿se ven franjas estables? */
export const MCQ3_OPTIONS_F30 = ['noFringes', 'stableFringes', 'brighter'] as const;

export const SINGLE_ROWS = 2;
export const DOUBLE_ROWS = 3;
export const DIST_ROWS = 4;

export interface F30Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF30, InstrumentRow>;
  align: AlignRow;
  singleRows: SingleRow[];
  doubleRows: DoubleRow[];
  distRows: DistRow[];
  calc: Record<CalcFieldF30, Entry>;
  mcq1: string;
  mcq2: string;
  mcq3: string;
  contrastText: string;
  analysis: Record<QuestionF30, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', unit: '', readingId: null });
export const singleRow = (): SingleRow => ({ wId: null, dId: null, lId: null, plusId: null, minusId: null, m: '', y: '', a: '', aUnit: '' });
export const doubleRow = (): DoubleRow => ({ pId: null, dId: null, lId: null, plusId: null, minusId: null, n: '', dy: '', d: '', dUnit: '' });
export const distRow = (): DistRow => ({ dId: null, plusId: null, minusId: null, n: '', dy: '' });

export function emptyF30Notebook(): F30Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F30.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F30Notebook['instruments'],
    align: { nearId: null, farId: null },
    singleRows: Array.from({ length: SINGLE_ROWS }, singleRow),
    doubleRows: Array.from({ length: DOUBLE_ROWS }, doubleRow),
    distRows: Array.from({ length: DIST_ROWS }, distRow),
    calc: Object.fromEntries(CALC_FIELDS_F30.map((k) => [k, entry()])) as F30Notebook['calc'],
    mcq1: '',
    mcq2: '',
    mcq3: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F30.map((q) => [q, ''])) as F30Notebook['analysis'],
    closure: '',
    history: [],
  };
}

/** Valor de una longitud escrita con su unidad, en metros (NaN si falta la unidad o el número). */
export function lengthM(value: string, unit: string): number {
  const k = UNIT_TO_M_F30[(unit ?? '').trim()];
  const x = parseNum(value);
  return k && Number.isFinite(x) ? x * k : NaN;
}

export { parseNum, isNum, answered };
export const answeredCountF30 = (nb: F30Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
