/**
 * §12 — libreta de F23. Cuadros: hipótesis (con el signo predicho del primer lóbulo); instrumentos (resolución, u_B,
 * estado de calibración); montaje (masa del carro con el imán y vueltas de cada bobina, escritas con unidad);
 * resistencias de las bobinas (importadas del óhmetro); tres ensayos nominales (bobina A, rapidez de la mano ≈ 0,5 m/s:
 * picos, área del primer lóbulo y rapidez importados; k = |ε|/v escrita); tres comparaciones (bobina B, doble rapidez,
 * imán invertido: lecturas importadas y cociente esperado y medido escritos); Lenz y energía (rapideces de entrada y
 * salida con la bobina abierta y con carga, ∫V² dt importados; corrientes, ΔK, W, E_eléctrica escritas); cálculos
 * con incertidumbre; opción múltiple; contraste, cinco preguntas y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
  /** Unidad escrita (solo los datos de montaje). */
  unit?: string;
}

export const INSTRUMENTS_F23 = ['volt', 'logger', 'encoder', 'ohm'] as const;
export type InstrumentF23 = (typeof INSTRUMENTS_F23)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: masa del carro con el imán (de su etiqueta) y vueltas de las bobinas A y B. */
export const SETUP_FIELDS_F23 = ['mass', 'NA', 'NB'] as const;
export type SetupFieldF23 = (typeof SETUP_FIELDS_F23)[number];

/** Un ensayo: rapidez en la bobina, pico positivo y negativo, área del primer lóbulo (importados); k escrita. */
export interface TrialRow {
  speedId: string | null;
  maxId: string | null;
  minId: string | null;
  areaId: string | null;
  k: string;
}

export const COMPARE_KINDS_F23 = ['coilB', 'speed', 'polarity'] as const;
export type CompareKindF23 = (typeof COMPARE_KINDS_F23)[number];

/** Comparación: un ensayo y el cociente esperado (predicho) y medido frente a la media nominal. */
export interface CompareRow extends TrialRow {
  expected: string;
  measured: string;
}

/** Lenz y energía: pasada libre con la bobina abierta y con carga. */
export interface LenzRow {
  openInId: string | null;
  openOutId: string | null;
  loadInId: string | null;
  loadOutId: string | null;
  energyId: string | null;
  /** Corriente máxima escrita en cada pasada (A). */
  iOpen: string;
  iLoad: string;
  /** ΔK abierta y con carga, trabajo magnético, energía eléctrica (J). */
  dKopen: string;
  dKload: string;
  wMag: string;
  eEl: string;
}

export const CALC_FIELDS_F23 = ['k', 'lambda', 'ratioN', 'ratioV', 'ratioPol', 'eRatio'] as const;
export type CalcFieldF23 = (typeof CALC_FIELDS_F23)[number];
export const CALC_UNIT_F23: Record<CalcFieldF23, string> = { k: 'V·s/m', lambda: 'Wb', ratioN: '—', ratioV: '—', ratioPol: '—', eRatio: '—' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F23: CalcFieldF23[] = ['k', 'lambda'];

export const SIGNS_F23 = ['negative', 'positive'] as const;
export const QUESTIONS_F23 = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;
export type QuestionF23 = (typeof QUESTIONS_F23)[number];
/** Opción múltiple 1: con el imán quieto dentro de la bobina, ¿qué marca el voltímetro? */
export const MCQ1_OPTIONS_F23 = ['zero', 'constant', 'maximum'] as const;
/** Opción múltiple 2: ¿de dónde sale la energía eléctrica disipada en la carga? */
export const MCQ2_OPTIONS_F23 = ['work', 'magnet', 'nothing'] as const;

export const NOMINAL_ROWS = 3;

export interface F23Notebook {
  hypothesis: { question: string; prediction: string; sign: string };
  instruments: Record<InstrumentF23, InstrumentRow>;
  setup: Record<SetupFieldF23, Entry>;
  resist: { aId: string | null; bId: string | null };
  nominal: TrialRow[];
  compare: Record<CompareKindF23, CompareRow>;
  lenz: LenzRow;
  calc: Record<CalcFieldF23, Entry>;
  mcq1: string;
  mcq2: string;
  contrastText: string;
  analysis: Record<QuestionF23, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const trialRow = (): TrialRow => ({ speedId: null, maxId: null, minId: null, areaId: null, k: '' });
export const compareRow = (): CompareRow => ({ ...trialRow(), expected: '', measured: '' });
export const lenzRow = (): LenzRow => ({ openInId: null, openOutId: null, loadInId: null, loadOutId: null, energyId: null, iOpen: '', iLoad: '', dKopen: '', dKload: '', wMag: '', eEl: '' });

export function emptyF23Notebook(): F23Notebook {
  return {
    hypothesis: { question: '', prediction: '', sign: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F23.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F23Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F23.map((k) => [k, { ...entry(), unit: '' }])) as F23Notebook['setup'],
    resist: { aId: null, bId: null },
    nominal: Array.from({ length: NOMINAL_ROWS }, trialRow),
    compare: { coilB: compareRow(), speed: compareRow(), polarity: compareRow() },
    lenz: lenzRow(),
    calc: Object.fromEntries(CALC_FIELDS_F23.map((k) => [k, entry()])) as F23Notebook['calc'],
    mcq1: '',
    mcq2: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F23.map((q) => [q, ''])) as F23Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF23 = (nb: F23Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
