/**
 * §12 — libreta de F29. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (longitud de
 * onda del filtro y corrimiento del polo, escritos); reflexión ×3 (ángulos incidente y reflejado importados del disco);
 * refracción ×3 (incidente y refractado importados; n escrito); ángulo crítico (lectura importada; n escrito); Fresnel
 * (potencia directa, reflejada y transmitida importadas; R y T escritos); espejo cóncavo ×3 (posiciones del objeto, el
 * espejo y la pantalla y altura de la imagen importadas; d_o, d_i, f y m escritos); cálculos con unidad e
 * incertidumbre; opción múltiple; contraste, cinco preguntas y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
  /** Unidad elegida (solo en las celdas que la piden). */
  unit?: string;
}

export const INSTRUMENTS_F29 = ['disc', 'detector', 'rail', 'screen'] as const;
export type InstrumentF29 = (typeof INSTRUMENTS_F29)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: longitud de onda del filtro (nm) y corrimiento del polo delante del índice del carro (cm), escritos. */
export const SETUP_FIELDS_F29 = ['lambda', 'poleOff'] as const;
export type SetupFieldF29 = (typeof SETUP_FIELDS_F29)[number];
export const SETUP_UNIT_F29: Record<SetupFieldF29, string> = { lambda: 'nm', poleOff: 'cm' };

/** Reflexión: ángulo incidente y reflejado (lecturas del disco). */
export interface ReflRow {
  iId: string | null;
  rId: string | null;
  thetaI: string;
  thetaR: string;
}

/** Refracción (aire → vidrio por la cara plana): incidente y refractado importados; n = sen θi / sen θt escrito. */
export interface RefrRow {
  iId: string | null;
  tId: string | null;
  thetaI: string;
  thetaT: string;
  n: string;
}

/** Ángulo crítico (vidrio → aire, cara curva hacia la fuente): lectura importada; n = 1/sen θc escrito. */
export interface CritRow {
  cId: string | null;
  thetaC: string;
  n: string;
}

/** Fresnel en la cara plana: potencia directa (sin elemento), reflejada y transmitida; R = I_r/I₀ y T = I_t/I₀. */
export interface FresnelRow {
  i0Id: string | null;
  irId: string | null;
  itId: string | null;
  R: string;
  T: string;
}

/** Espejo cóncavo: posiciones (regla) del objeto, del carro del espejo y de la pantalla, y altura de la imagen; d_o, d_i (cm), f (cm) y m. */
export interface MirrorRow {
  oId: string | null;
  mId: string | null;
  sId: string | null;
  hId: string | null;
  dObj: string;
  dImg: string;
  f: string;
  m: string;
}

export const CALC_FIELDS_F29 = ['n', 'thetaC', 'thetaCPred', 'nFromC', 'f', 'R', 'diConvex', 'loss', 'devRefl'] as const;
export type CalcFieldF29 = (typeof CALC_FIELDS_F29)[number];
/** Unidad por defecto de cada cálculo; las celdas con opciones piden elegirla (F29-E08). */
export const CALC_UNIT_F29: Record<CalcFieldF29, string> = { n: '—', thetaC: '°', thetaCPred: '°', nFromC: '—', f: 'cm', R: 'cm', diConvex: 'cm', loss: '—', devRefl: '°' };
export const CALC_UNIT_OPTIONS_F29: Partial<Record<CalcFieldF29, string[]>> = { thetaC: ['°', 'rad'], thetaCPred: ['°', 'rad'], f: ['cm', 'm'], R: ['cm', 'm'], diConvex: ['cm', 'm'] };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F29: CalcFieldF29[] = ['n', 'thetaC', 'f'];

export const QUESTIONS_F29 = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;
export type QuestionF29 = (typeof QUESTIONS_F29)[number];
/** Opción múltiple 1: del vidrio al aire por debajo del ángulo crítico, ¿qué pasa en la cara plana? */
export const MCQ1_OPTIONS_F29 = ['both', 'none', 'all'] as const;
/** Opción múltiple 2: ¿qué imagen da un espejo convexo de un objeto real? */
export const MCQ2_OPTIONS_F29 = ['virtual', 'real', 'none'] as const;

export const REFL_ROWS = 3;
export const REFR_ROWS = 3;
export const MIRROR_ROWS = 3;

export interface F29Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF29, InstrumentRow>;
  setup: Record<SetupFieldF29, Entry>;
  reflRows: ReflRow[];
  refrRows: RefrRow[];
  critical: CritRow;
  fresnel: FresnelRow;
  mirrorRows: MirrorRow[];
  calc: Record<CalcFieldF29, Entry>;
  mcq1: string;
  mcq2: string;
  contrastText: string;
  analysis: Record<QuestionF29, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const reflRow = (): ReflRow => ({ iId: null, rId: null, thetaI: '', thetaR: '' });
export const refrRow = (): RefrRow => ({ iId: null, tId: null, thetaI: '', thetaT: '', n: '' });
export const critRow = (): CritRow => ({ cId: null, thetaC: '', n: '' });
export const fresnelRow = (): FresnelRow => ({ i0Id: null, irId: null, itId: null, R: '', T: '' });
export const mirrorRow = (): MirrorRow => ({ oId: null, mId: null, sId: null, hId: null, dObj: '', dImg: '', f: '', m: '' });

export function emptyF29Notebook(): F29Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F29.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F29Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F29.map((k) => [k, entry()])) as F29Notebook['setup'],
    reflRows: Array.from({ length: REFL_ROWS }, reflRow),
    refrRows: Array.from({ length: REFR_ROWS }, refrRow),
    critical: critRow(),
    fresnel: fresnelRow(),
    mirrorRows: Array.from({ length: MIRROR_ROWS }, mirrorRow),
    calc: Object.fromEntries(CALC_FIELDS_F29.map((k) => [k, entry()])) as F29Notebook['calc'],
    mcq1: '',
    mcq2: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F29.map((q) => [q, ''])) as F29Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF29 = (nb: F29Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
