/**
 * §12 — libreta de F14. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (m, radio de
 * la excéntrica y F₀ escritos); calibración estática de k ×3 (posición y fuerza importadas del mismo agarre);
 * oscilación libre (dos crestas y una velocidad importadas; N, T, U y K escritos); oscilación amortiguada (dos crestas
 * importadas); regímenes ×3 (dial y asentamiento importados; clase elegida); forzado ×6 (respuesta estacionaria
 * importada; ω y X predicha escritas); cálculos con incertidumbre; opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F14 = ['camera', 'force', 'logger', 'dial', 'encoder'] as const;
export type InstrumentF14 = (typeof INSTRUMENTS_F14)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: masa del carro (kg), radio de la excéntrica (cm) y amplitud de la fuerza F₀ = k·a (N), escritos. */
export const SETUP_FIELDS_F14 = ['m', 'a', 'F0'] as const;
export type SetupFieldF14 = (typeof SETUP_FIELDS_F14)[number];
export const SETUP_UNIT_F14: Record<SetupFieldF14, string> = { m: 'kg', a: 'cm', F0: 'N' };

/** Calibración estática: posición (cámara) y fuerza (sensor) con el carro sostenido en el mismo agarre. */
export interface KRow {
  posId: string | null;
  forceId: string | null;
}

/** Oscilación libre: crestas A y B del mismo registro y una velocidad en un cruce; N, T (s), U y K (J) escritos. */
export interface FreeRow {
  aId: string | null;
  bId: string | null;
  vId: string | null;
  N: string;
  T: string;
  U: string;
  K: string;
}

/** Oscilación amortiguada: crestas A y B del mismo registro con el émbolo acoplado. */
export interface DampedRow {
  aId: string | null;
  bId: string | null;
}

/** Régimen: lectura del dial y asentamiento importados; clase elegida (sub, crítico, sobre). */
export interface RegimeRow {
  dialId: string | null;
  settleId: string | null;
  cls: string;
}

/** Forzado: respuesta estacionaria importada (X, f, δ); ω (rad/s) y X predicha (m) escritas. */
export interface ForcedRow {
  steadyId: string | null;
  omega: string;
  Xpred: string;
}

export const CALC_FIELDS_F14 = ['k', 'f0', 'b', 'zeta', 'eRatio', 'heat', 'fPeak', 'P'] as const;
export type CalcFieldF14 = (typeof CALC_FIELDS_F14)[number];
export const CALC_UNIT_F14: Record<CalcFieldF14, string> = { k: 'N/m', f0: 'Hz', b: 'kg/s', zeta: '—', eRatio: '—', heat: 'J', fPeak: 'Hz', P: 'W' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F14: CalcFieldF14[] = ['k', 'f0', 'b'];

export const CLASSES_F14 = ['under', 'critical', 'over'] as const;
export const QUESTIONS_F14 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF14 = (typeof QUESTIONS_F14)[number];
/** Opción múltiple: ¿a dónde fue la mayor parte de la energía perdida en el registro amortiguado? */
export const MCQ_OPTIONS_F14 = ['air', 'damper', 'spring'] as const;

export const K_ROWS = 3;
export const REGIME_ROWS = 3;
export const FORCED_ROWS = 6;

export interface F14Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF14, InstrumentRow>;
  setup: Record<SetupFieldF14, Entry>;
  kRows: KRow[];
  free: FreeRow;
  damped: DampedRow;
  regRows: RegimeRow[];
  forcedRows: ForcedRow[];
  calc: Record<CalcFieldF14, Entry>;
  mcq: string;
  contrastText: string;
  analysis: Record<QuestionF14, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const kRow = (): KRow => ({ posId: null, forceId: null });
export const freeRow = (): FreeRow => ({ aId: null, bId: null, vId: null, N: '', T: '', U: '', K: '' });
export const dampedRow = (): DampedRow => ({ aId: null, bId: null });
export const regimeRow = (): RegimeRow => ({ dialId: null, settleId: null, cls: '' });
export const forcedRow = (): ForcedRow => ({ steadyId: null, omega: '', Xpred: '' });

export function emptyF14Notebook(): F14Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F14.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F14Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F14.map((k) => [k, entry()])) as F14Notebook['setup'],
    kRows: Array.from({ length: K_ROWS }, kRow),
    free: freeRow(),
    damped: dampedRow(),
    regRows: Array.from({ length: REGIME_ROWS }, regimeRow),
    forcedRows: Array.from({ length: FORCED_ROWS }, forcedRow),
    calc: Object.fromEntries(CALC_FIELDS_F14.map((k) => [k, entry()])) as F14Notebook['calc'],
    mcq: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F14.map((q) => [q, ''])) as F14Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF14 = (nb: F14Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
