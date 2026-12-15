/**
 * §12 — libreta de F17. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (radio de las
 * esferas, escrito); cargas del banco (lecturas del generador); Coulomb ×6 (posición de la regla y fuerza importadas;
 * 1/r² y |F| escritas); tres repeticiones a 10 cm; sentido de la fuerza; superposición (componentes de la fuerza sobre
 * la carga de prueba con dos y con tres fuentes, carga de prueba y potencial importados; |F| neta, E neto escritos);
 * mapa del papel ×9 (lecturas del voltímetro) y tensión de la fuente; cálculos con incertidumbre; opción múltiple;
 * contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F17 = ['gen', 'force', 'ruler', 'caliper', 'probe', 'electrometer', 'meter', 'supply'] as const;
export type InstrumentF17 = (typeof INSTRUMENTS_F17)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: radio de las esferas (m), escrito. */
export const SETUP_FIELDS_F17 = ['radius'] as const;
export type SetupFieldF17 = (typeof SETUP_FIELDS_F17)[number];
export const SETUP_UNIT_F17: Record<SetupFieldF17, string> = { radius: 'm' };

/** Cargas del banco: lecturas del generador al cargar A (q₁) y B (q₂). */
export interface ChargesRow {
  q1Id: string | null;
  q2Id: string | null;
}

/** Fila de Coulomb: posición del carro (regla) y fuerza importadas; 1/r² (1/m²) y |F| (N) escritas. */
export interface CoulombRow {
  rId: string | null;
  fId: string | null;
  invR2: string;
  fAbs: string;
}

/** Superposición: componentes de la fuerza sobre la carga de prueba (sonda) con dos y con tres fuentes. */
export interface SupPair {
  fxId: string | null;
  fyId: string | null;
}

export interface SuperRow {
  two: SupPair;
  three: SupPair;
  /** Carga de prueba (lectura del generador) y potencial en Q (electrómetro). */
  qId: string | null;
  vId: string | null;
  /** |F| neta con tres fuentes (N) y componentes de la fuerza de la tercera sola (N), escritas. */
  F3: string;
  fc3x: string;
  fc3y: string;
}

/** Mapa del papel: lecturas del voltímetro y de la fuente. */
export interface MapRow {
  vIds: Array<string | null>;
  sourceId: string | null;
}

export const CALC_FIELDS_F17 = ['slope', 'kExp', 'nExp', 'F10', 'Enet', 'Epaper'] as const;
export type CalcFieldF17 = (typeof CALC_FIELDS_F17)[number];
export const CALC_UNIT_F17: Record<CalcFieldF17, string> = { slope: 'N·m²', kExp: 'N·m²/C²', nExp: '—', F10: 'N', Enet: 'N/C', Epaper: 'V/m' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F17: CalcFieldF17[] = ['kExp', 'F10', 'Enet', 'Epaper'];

export const SENSES_F17 = ['attractive', 'repulsive'] as const;
export const QUESTIONS_F17 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF17 = (typeof QUESTIONS_F17)[number];
/** Opción múltiple: qué indican las flechas del mapa (E08), unidad del potencial (E09), papel vs espacio libre (E14), campo de una carga negativa (E19). */
export const MCQ_ARROWS_F17 = ['field', 'equipotential', 'current'] as const;
export const MCQ_UNIT_F17 = ['V', 'N/C', 'N'] as const;
export const MCQ_PAPER_F17 = ['boundaries', 'identical', 'noField'] as const;
export const MCQ_NEGATIVE_F17 = ['inward', 'outward', 'none'] as const;
export const MCQ_KEYS_F17 = ['mcqArrows', 'mcqUnit', 'mcqPaper', 'mcqNegative'] as const;
export type McqKeyF17 = (typeof MCQ_KEYS_F17)[number];
export const MCQ_OPTIONS_F17: Record<McqKeyF17, readonly string[]> = { mcqArrows: MCQ_ARROWS_F17, mcqUnit: MCQ_UNIT_F17, mcqPaper: MCQ_PAPER_F17, mcqNegative: MCQ_NEGATIVE_F17 };
export const MCQ_CORRECT_F17: Record<McqKeyF17, string> = { mcqArrows: 'field', mcqUnit: 'V', mcqPaper: 'boundaries', mcqNegative: 'inward' };
/** Respuesta equivocada de cada pregunta → error que delata. */
export const MCQ_ERR_F17: Record<McqKeyF17, string> = { mcqArrows: 'E08', mcqUnit: 'E09', mcqPaper: 'E14', mcqNegative: 'E19' };

export const COULOMB_ROWS = 6;
export const REPEATS_F17 = 3;
export const MAP_POINTS = 9;

export interface F17Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF17, InstrumentRow>;
  setup: Record<SetupFieldF17, Entry>;
  charges: ChargesRow;
  coulombRows: CoulombRow[];
  /** Tres lecturas de fuerza repetidas a 10 cm. */
  repeatIds: Array<string | null>;
  sense: string;
  sup: SuperRow;
  map: MapRow;
  calc: Record<CalcFieldF17, Entry>;
  mcq: Record<McqKeyF17, string>;
  contrastText: string;
  analysis: Record<QuestionF17, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const coulombRow = (): CoulombRow => ({ rId: null, fId: null, invR2: '', fAbs: '' });
export const supPair = (): SupPair => ({ fxId: null, fyId: null });
export const superRow = (): SuperRow => ({ two: supPair(), three: supPair(), qId: null, vId: null, F3: '', fc3x: '', fc3y: '' });
export const mapRow = (): MapRow => ({ vIds: Array.from({ length: MAP_POINTS }, () => null), sourceId: null });

export function emptyF17Notebook(): F17Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F17.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F17Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F17.map((k) => [k, entry()])) as F17Notebook['setup'],
    charges: { q1Id: null, q2Id: null },
    coulombRows: Array.from({ length: COULOMB_ROWS }, coulombRow),
    repeatIds: Array.from({ length: REPEATS_F17 }, () => null),
    sense: '',
    sup: superRow(),
    map: mapRow(),
    calc: Object.fromEntries(CALC_FIELDS_F17.map((k) => [k, entry()])) as F17Notebook['calc'],
    mcq: Object.fromEntries(MCQ_KEYS_F17.map((k) => [k, ''])) as F17Notebook['mcq'],
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F17.map((q) => [q, ''])) as F17Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF17 = (nb: F17Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
