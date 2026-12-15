/**
 * §12 — libreta de F13. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (masa del
 * portamasas y de los cuatro discos, importadas de la balanza); equilibrio ×3 (distancia importada, masa escrita);
 * oscilaciones ×3 (dos crestas importadas; masa, N y T escritos); ajuste x(t) de un registro (equilibrio y dos crestas
 * importados; A, ω, φ y decrecimiento escritos); péndulo ×4 (regla arriba y abajo, ángulo y periodo importados; L y T
 * predicho escritos); cálculos con incertidumbre; opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F13 = ['sensor', 'logger', 'gate', 'balance', 'scale', 'protractor'] as const;
export type InstrumentF13 = (typeof INSTRUMENTS_F13)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

export const SETUP_FIELDS_F13 = ['mH', 'm4'] as const;
export type SetupFieldF13 = (typeof SETUP_FIELDS_F13)[number];
export const SETUP_UNIT_F13: Record<SetupFieldF13, string> = { mH: 'g', m4: 'g' };
export const SETUP_SOURCE_F13: Record<SetupFieldF13, { kind: string; target: string }> = { mH: { kind: 'mass', target: 'hanger' }, m4: { kind: 'mass', target: 'disks' } };

/** Equilibrio con una carga: distancia del detector importada; masa colgada (kg) escrita. */
export interface StaticRow {
  eqId: string | null;
  m: string;
}

/** Oscilación con una carga: crestas A y B del mismo registro; masa (kg), N ciclos y T (s) escritos. */
export interface DynRow {
  aId: string | null;
  bId: string | null;
  m: string;
  N: string;
  T: string;
}

/** Ajuste x(t) = A cos(ωt + φ) de un registro: equilibrio y dos crestas importados; A (m), ω (rad/s), φ (rad) y A_B/A_A. */
export interface OscFit {
  eqId: string | null;
  c1Id: string | null;
  c2Id: string | null;
  A: string;
  omega: string;
  phi: string;
  decay: string;
}

/** Fila del péndulo: regla arriba y abajo del balín, ángulo y periodo importados; L (m) y T predicho (s) escritos. */
export interface PendRow {
  topId: string | null;
  botId: string | null;
  angleId: string | null;
  periodId: string | null;
  L: string;
  Tpred: string;
}

export const CALC_FIELDS_F13 = ['kStatic', 'kDyn', 'g', 'f100', 'ratio'] as const;
export type CalcFieldF13 = (typeof CALC_FIELDS_F13)[number];
export const CALC_UNIT_F13: Record<CalcFieldF13, string> = { kStatic: 'N/m', kDyn: 'N/m', g: 'm/s²', f100: 'Hz', ratio: '—' };

export const QUESTIONS_F13 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF13 = (typeof QUESTIONS_F13)[number];
/** Opción múltiple: ¿qué modelo describe el registro con la aleta? */
export const MCQ_OPTIONS_F13 = ['shm', 'damped', 'forced'] as const;

export const STATIC_ROWS = 3;
export const DYN_ROWS = 3;
export const PEND_ROWS = 4;

export interface F13Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF13, InstrumentRow>;
  setup: Record<SetupFieldF13, Entry>;
  staticRows: StaticRow[];
  dynRows: DynRow[];
  osc: OscFit;
  pendRows: PendRow[];
  calc: Record<CalcFieldF13, Entry>;
  mcq: string;
  contrastText: string;
  analysis: Record<QuestionF13, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const staticRow = (): StaticRow => ({ eqId: null, m: '' });
export const dynRow = (): DynRow => ({ aId: null, bId: null, m: '', N: '', T: '' });
export const pendRow = (): PendRow => ({ topId: null, botId: null, angleId: null, periodId: null, L: '', Tpred: '' });
export const oscFit = (): OscFit => ({ eqId: null, c1Id: null, c2Id: null, A: '', omega: '', phi: '', decay: '' });

export function emptyF13Notebook(): F13Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F13.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F13Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F13.map((k) => [k, entry()])) as F13Notebook['setup'],
    staticRows: Array.from({ length: STATIC_ROWS }, staticRow),
    dynRows: Array.from({ length: DYN_ROWS }, dynRow),
    osc: oscFit(),
    pendRows: Array.from({ length: PEND_ROWS }, pendRow),
    calc: Object.fromEntries(CALC_FIELDS_F13.map((k) => [k, entry()])) as F13Notebook['calc'],
    mcq: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F13.map((q) => [q, ''])) as F13Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF13 = (nb: F13Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
