/**
 * §12 — libreta de F25. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (lado de
 * las placas y espesor de la lámina, escritos); componentes (R de los dos resistores y tensión inicial del capacitor
 * importadas; C nominal escrita); carga (cuatro cursores, la asíntota y el cruce importados; τ escrita); descarga ×2
 * (tensión inicial, cruce y R importados; τ y RC escritas); onda cuadrada (meseta alta y baja y cruce importados; Vpp y
 * τ escritas); placas ×3 (separación, carga y tensión importadas; condición, C y U escritas); cálculos con
 * incertidumbre; opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F25 = ['dmm', 'scope', 'elec', 'vernier', 'supply'] as const;
export type InstrumentF25 = (typeof INSTRUMENTS_F25)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: lado de las placas (m) y espesor de la lámina (m), escritos. */
export const SETUP_FIELDS_F25 = ['side', 'slabT'] as const;
export type SetupFieldF25 = (typeof SETUP_FIELDS_F25)[number];
export const SETUP_UNIT_F25: Record<SetupFieldF25, string> = { side: 'm', slabT: 'm' };

/** Componentes: R de los dos resistores (óhmetro), tensión inicial del capacitor (voltímetro) y C nominal (F) escrita. */
export interface CompRow {
  r1Id: string | null;
  r2Id: string | null;
  v0Id: string | null;
  cNom: string;
}

/** Carga: cuatro cursores sobre v_C, la asíntota y el cruce del nivel 0,632·V∞; τ (s) escrita. */
export interface ChargeRow {
  pIds: Array<string | null>;
  infId: string | null;
  crossId: string | null;
  tau: string;
}

/** Descarga: tensión inicial (cursor en t = 0), cruce del nivel 0,368·V₀ y R del resistor usado; τ y RC (s) escritas. */
export interface DischargeRow {
  v0Id: string | null;
  crossId: string | null;
  rId: string | null;
  tau: string;
  rc: string;
}

/** Onda cuadrada: mesetas alta y baja de v_C y cruce de cero tras el flanco; Vpp (V) y τ (s) escritas. */
export interface SquareRow {
  hiId: string | null;
  loId: string | null;
  crossId: string | null;
  vpp: string;
  tau: string;
}

/** Placas: separación (vernier), carga y tensión (electrómetro); condición (V fija o Q fija), C (pF) y U (nJ) escritas. */
export interface PlateRow {
  gapId: string | null;
  qId: string | null;
  vId: string | null;
  cond: string;
  C: string;
  U: string;
}

export const CALC_FIELDS_F25 = ['tau', 'rc', 'q', 'cAirPred', 'cAir', 'er', 'uRatio'] as const;
export type CalcFieldF25 = (typeof CALC_FIELDS_F25)[number];
export const CALC_UNIT_F25: Record<CalcFieldF25, string> = { tau: 's', rc: 's', q: 'µC', cAirPred: 'pF', cAir: 'pF', er: '—', uRatio: '—' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F25: CalcFieldF25[] = ['tau', 'cAirPred', 'cAir', 'er'];

export const CONDITIONS_F25 = ['V', 'Q'] as const;
export const QUESTIONS_F25 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF25 = (typeof QUESTIONS_F25)[number];
/** Opción múltiple 1: ¿cómo es la corriente durante la carga? */
export const MCQ1_OPTIONS_F25 = ['decays', 'grows', 'constant'] as const;
/** Opción múltiple 2: en un flanco de la onda cuadrada, ¿qué hace v_C? */
export const MCQ2_OPTIONS_F25 = ['continuous', 'jumps'] as const;
/** Opción múltiple 3: con la batería conectada, ¿qué pasa con la energía al insertar la lámina? */
export const MCQ3_OPTIONS_F25 = ['increases', 'same', 'decreases'] as const;

export const CHARGE_POINTS = 4;
export const DISCHARGE_ROWS = 2;
export const PLATE_ROWS = 3;

export interface F25Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF25, InstrumentRow>;
  setup: Record<SetupFieldF25, Entry>;
  comp: CompRow;
  charge: ChargeRow;
  dischargeRows: DischargeRow[];
  square: SquareRow;
  plateRows: PlateRow[];
  calc: Record<CalcFieldF25, Entry>;
  mcq1: string;
  mcq2: string;
  mcq3: string;
  contrastText: string;
  analysis: Record<QuestionF25, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const compRow = (): CompRow => ({ r1Id: null, r2Id: null, v0Id: null, cNom: '' });
export const chargeRow = (): ChargeRow => ({ pIds: Array.from({ length: CHARGE_POINTS }, () => null), infId: null, crossId: null, tau: '' });
export const dischargeRow = (): DischargeRow => ({ v0Id: null, crossId: null, rId: null, tau: '', rc: '' });
export const squareRow = (): SquareRow => ({ hiId: null, loId: null, crossId: null, vpp: '', tau: '' });
export const plateRow = (): PlateRow => ({ gapId: null, qId: null, vId: null, cond: '', C: '', U: '' });

export function emptyF25Notebook(): F25Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F25.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F25Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F25.map((k) => [k, entry()])) as F25Notebook['setup'],
    comp: compRow(),
    charge: chargeRow(),
    dischargeRows: Array.from({ length: DISCHARGE_ROWS }, dischargeRow),
    square: squareRow(),
    plateRows: Array.from({ length: PLATE_ROWS }, plateRow),
    calc: Object.fromEntries(CALC_FIELDS_F25.map((k) => [k, entry()])) as F25Notebook['calc'],
    mcq1: '',
    mcq2: '',
    mcq3: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F25.map((q) => [q, ''])) as F25Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF25 = (nb: F25Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
