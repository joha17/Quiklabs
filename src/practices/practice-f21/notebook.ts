/**
 * §12 — libreta de F21. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (lado del
 * marco escrito); campo terrestre (rumbo, inclinación y tres componentes importadas; Bh, I, |B| y declinación
 * escritas); mapa ×6 (Bx y By importadas; |B| y ángulo escritos); eje del imán (dos lecturas importadas; r₁, r₂ y la
 * razón escritas); superposición ×2 (rumbo con el imán y Bx en el mismo punto importados; B por la brújula y por la sonda
 * escritos); Tabla B: B contra I ×6 (corriente, campo y temperatura del alambre importados; B_bobina escrito); Tabla C:
 * B contra N ×4 (vueltas, corriente y campo importados; B_bobina escrito); cálculos con incertidumbre; opción múltiple;
 * contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F21 = ['tesla', 'compass', 'dip', 'ammeter', 'thermo', 'grid'] as const;
export type InstrumentF21 = (typeof INSTRUMENTS_F21)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: lado del marco (m), escrito. */
export const SETUP_FIELDS_F21 = ['a'] as const;
export type SetupFieldF21 = (typeof SETUP_FIELDS_F21)[number];
export const SETUP_UNIT_F21: Record<SetupFieldF21, string> = { a: 'm' };

/** Campo terrestre: rumbo de la brújula, inclinación y Bx, By, Bz de la sonda 1 importados; Bh, I, |B| y declinación escritas. */
export interface EarthRow {
  hId: string | null;
  dId: string | null;
  bxId: string | null;
  byId: string | null;
  bzId: string | null;
  bh: string;
  incl: string;
  bTotal: string;
  decl: string;
}

/** Punto del mapa: Bx (eje +x) y By (eje +y) en el mismo lugar; |B| (µT) y ángulo desde +x (°) escritos. */
export interface MapRow {
  bxId: string | null;
  byId: string | null;
  mag: string;
  ang: string;
}

/** Eje del imán: Bx a r₁ y a r₂ = 2r₁; r₁ y r₂ (cm) y razón (B₁ − B_Tx)/(B₂ − B_Tx) escritas. */
export interface AxialRow {
  aId: string | null;
  bId: string | null;
  r1: string;
  r2: string;
  ratio: string;
}

/** Superposición: rumbo de la brújula con el imán y Bx de la sonda en el mismo punto; B por la brújula y por la sonda (µT). */
export interface SuperRow {
  hId: string | null;
  bId: string | null;
  bComp: string;
  bHall: string;
}

/** Tabla B: corriente, campo en el centro y temperatura del alambre importados; B de la bobina (µT) escrito. */
export interface CoilIRow {
  iId: string | null;
  bId: string | null;
  tId: string | null;
  bCoil: string;
}

/** Tabla C: vueltas (contador del marco), corriente y campo importados; B de la bobina (µT) escrito. */
export interface CoilNRow {
  nId: string | null;
  iId: string | null;
  bId: string | null;
  bCoil: string;
}

export const CALC_FIELDS_F21 = ['bh', 'incl', 'm', 'ratio', 'kI', 'b0', 'kN', 'kTheory'] as const;
export type CalcFieldF21 = (typeof CALC_FIELDS_F21)[number];
export const CALC_UNIT_F21: Record<CalcFieldF21, string> = { bh: 'µT', incl: '°', m: 'A·m²', ratio: '—', kI: 'µT/A', b0: 'µT', kN: 'µT/vuelta', kTheory: 'µT/A' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F21: CalcFieldF21[] = ['bh', 'm', 'kI', 'kN'];

export const QUESTIONS_F21 = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;
export type QuestionF21 = (typeof QUESTIONS_F21)[number];
/** Opción múltiple 1: ¿qué le hace a una brújula (sin carga neta de polos) un campo casi uniforme? */
export const MCQ1_OPTIONS_F21 = ['torque', 'force', 'both'] as const;
/** Opción múltiple 2: al invertir la corriente, ¿qué cambia de signo en la sonda 2? */
export const MCQ2_OPTIONS_F21 = ['coilSign', 'totalSign', 'nothing'] as const;

export const MAP_ROWS = 6;
export const SUPER_ROWS = 2;
export const COIL_I_ROWS = 6;
export const COIL_N_ROWS = 4;

export interface F21Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF21, InstrumentRow>;
  setup: Record<SetupFieldF21, Entry>;
  earth: EarthRow;
  mapRows: MapRow[];
  axial: AxialRow;
  superRows: SuperRow[];
  coilIRows: CoilIRow[];
  coilNRows: CoilNRow[];
  calc: Record<CalcFieldF21, Entry>;
  mcq1: string;
  mcq2: string;
  contrastText: string;
  analysis: Record<QuestionF21, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const earthRow = (): EarthRow => ({ hId: null, dId: null, bxId: null, byId: null, bzId: null, bh: '', incl: '', bTotal: '', decl: '' });
export const mapRow = (): MapRow => ({ bxId: null, byId: null, mag: '', ang: '' });
export const axialRow = (): AxialRow => ({ aId: null, bId: null, r1: '', r2: '', ratio: '' });
export const superRow = (): SuperRow => ({ hId: null, bId: null, bComp: '', bHall: '' });
export const coilIRow = (): CoilIRow => ({ iId: null, bId: null, tId: null, bCoil: '' });
export const coilNRow = (): CoilNRow => ({ nId: null, iId: null, bId: null, bCoil: '' });

export function emptyF21Notebook(): F21Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F21.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F21Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F21.map((k) => [k, entry()])) as F21Notebook['setup'],
    earth: earthRow(),
    mapRows: Array.from({ length: MAP_ROWS }, mapRow),
    axial: axialRow(),
    superRows: Array.from({ length: SUPER_ROWS }, superRow),
    coilIRows: Array.from({ length: COIL_I_ROWS }, coilIRow),
    coilNRows: Array.from({ length: COIL_N_ROWS }, coilNRow),
    calc: Object.fromEntries(CALC_FIELDS_F21.map((k) => [k, entry()])) as F21Notebook['calc'],
    mcq1: '',
    mcq2: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F21.map((q) => [q, ''])) as F21Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF21 = (nb: F21Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
