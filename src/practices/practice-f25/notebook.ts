/**
 * §12 — libreta de F25. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); componentes (R_L de
 * la bobina y R del resistor importadas del óhmetro; L nominal y R del sensor escritas); ascensos ×3 (corriente final y
 * cruce del 63,2 % importados; τ escrita); régimen (v_L∞ del osciloscopio y v_R del multímetro importadas); extinciones
 * ×2 (corriente inicial, cruce del 36,8 % y R del resistor importados; τ escrita); cálculos con unidad e incertidumbre;
 * opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

/** Celda de cálculo: valor, incertidumbre y unidad elegida. */
export interface CalcEntry extends Entry {
  unit: string;
}

export const INSTRUMENTS_F25 = ['dmm', 'scope', 'iprobe', 'supply'] as const;
export type InstrumentF25 = (typeof INSTRUMENTS_F25)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Componentes: R_L (óhmetro sobre la bobina) y R (óhmetro sobre el resistor); L nominal (H) y R del sensor (Ω) escritas. */
export interface CompRow {
  rLId: string | null;
  rId: string | null;
  lNom: string;
  rSense: string;
}

/** Ascenso: corriente final (cursor al final de la ventana) y cruce del 63,2 % de esa corriente; τ (s) escrita. */
export interface RiseRow {
  infId: string | null;
  crossId: string | null;
  tau: string;
}

/** Régimen: v_L∞ (cursor del canal 1 sobre la bobina) y v_R (multímetro sobre el resistor). */
export interface SteadyRow {
  vLId: string | null;
  vRId: string | null;
}

/** Extinción: corriente inicial (cursor en t = 0), cruce del 36,8 % y R del resistor usado; τ (s) escrita. */
export interface DecayRow {
  i0Id: string | null;
  crossId: string | null;
  rId: string | null;
  tau: string;
}

export const CALC_FIELDS_F25 = ['rtot', 'tauPred', 'tau', 'L', 'iInf', 'U'] as const;
export type CalcFieldF25 = (typeof CALC_FIELDS_F25)[number];
/** Unidades que se pueden elegir en cada celda (con su factor a SI). */
export const CALC_UNITS_F25: Record<CalcFieldF25, Record<string, number>> = {
  rtot: { 'Ω': 1, 'mΩ': 1e-3, 'kΩ': 1e3 },
  tauPred: { s: 1, ms: 1e-3 },
  tau: { s: 1, ms: 1e-3 },
  L: { H: 1, mH: 1e-3 },
  iInf: { A: 1, mA: 1e-3 },
  U: { J: 1, mJ: 1e-3 },
};
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F25: CalcFieldF25[] = ['tau', 'L', 'U'];

export const QUESTIONS_F25 = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;
export type QuestionF25 = (typeof QUESTIONS_F25)[number];
/** Opción múltiple 1: al cerrar el conmutador (t = 0⁺), ¿cuánto vale v_L? */
export const MCQ1_OPTIONS_F25 = ['source', 'zero', 'half'] as const;
/** Opción múltiple 2: al abrir el lazo con corriente y sin diodo, ¿qué pasa? */
export const MCQ2_OPTIONS_F25 = ['spark', 'smooth', 'nothing'] as const;
/** Opción múltiple 3: en régimen, ¿cuánto vale la tensión entre los bornes de la bobina real? */
export const MCQ3_OPTIONS_F25 = ['rl', 'zero', 'source'] as const;

export const RISE_ROWS = 3;
export const DECAY_ROWS = 2;

export interface F25Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF25, InstrumentRow>;
  comp: CompRow;
  riseRows: RiseRow[];
  steady: SteadyRow;
  decayRows: DecayRow[];
  calc: Record<CalcFieldF25, CalcEntry>;
  mcq1: string;
  mcq2: string;
  mcq3: string;
  contrastText: string;
  analysis: Record<QuestionF25, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const calcEntry = (): CalcEntry => ({ value: '', uncertainty: '', readingId: null, unit: '' });
export const compRow = (): CompRow => ({ rLId: null, rId: null, lNom: '', rSense: '' });
export const riseRow = (): RiseRow => ({ infId: null, crossId: null, tau: '' });
export const decayRow = (): DecayRow => ({ i0Id: null, crossId: null, rId: null, tau: '' });

export function emptyF25Notebook(): F25Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F25.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F25Notebook['instruments'],
    comp: compRow(),
    riseRows: Array.from({ length: RISE_ROWS }, riseRow),
    steady: { vLId: null, vRId: null },
    decayRows: Array.from({ length: DECAY_ROWS }, decayRow),
    calc: Object.fromEntries(CALC_FIELDS_F25.map((k) => [k, calcEntry()])) as F25Notebook['calc'],
    mcq1: '',
    mcq2: '',
    mcq3: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F25.map((q) => [q, ''])) as F25Notebook['analysis'],
    closure: '',
    history: [],
  };
}

/** Valor de una celda de cálculo en SI (con la unidad elegida), o NaN. */
export function calcSI(e: CalcEntry, field: CalcFieldF25): number {
  const f = CALC_UNITS_F25[field][e.unit];
  const x = parseNum(e.value);
  return f && Number.isFinite(x) ? x * f : NaN;
}

export { parseNum, isNum, answered };
export const answeredCountF25 = (nb: F25Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
