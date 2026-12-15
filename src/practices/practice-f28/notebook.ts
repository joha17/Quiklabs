/**
 * §12 — libreta de F28. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (líneas por
 * mm de la red, escritas); calibración con el Hg (tres ángulos de +1 y uno de −1 importados; d escrito); líneas del Sol
 * ×3 (ángulo importado; orden, línea y λ escritos); ley de la distancia ×5 (posición del índice, origen de la regla y
 * lectura del luxómetro importados; rango, r y E neta escritos) con su fondo y su unidad; panel ×2; radiómetro
 * (irradiancia e iluminancia importadas; eficacia escrita); Malus ×4 (aro y lectura importados; cociente escrito);
 * filtros ×3; cálculos con incertidumbre; opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F28 = ['encoder', 'detector', 'lux', 'radiometer', 'rail', 'ring'] as const;
export type InstrumentF28 = (typeof INSTRUMENTS_F28)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: líneas por milímetro de la red (dato del fabricante, escrito). */
export const SETUP_FIELDS_F28 = ['linesMm'] as const;
export type SetupFieldF28 = (typeof SETUP_FIELDS_F28)[number];
export const SETUP_UNIT_F28: Record<SetupFieldF28, string> = { linesMm: '1/mm' };

/** Calibración con la verde del Hg (546,07 nm): tres ángulos del primer orden (+1) y uno del −1; paso d (µm) escrito. */
export interface CalibRow {
  plusIds: Array<string | null>;
  minusId: string | null;
  d: string;
}

/** Línea del Sol: ángulo importado; orden m, línea identificada y λ (nm) escritos. */
export interface LineRow {
  aId: string | null;
  order: string;
  line: string;
  lambda: string;
}

/** Fila de la ley de la distancia: posición del índice (regla), origen de la regla y lectura del luxómetro; rango (lx), r (m) y E neta (lx) escritos. */
export interface DistRow {
  xId: string | null;
  oId: string | null;
  eId: string | null;
  range: string;
  r: string;
  e: string;
}

/** Panel difusor: posición del índice y lectura; r (m) y E (lx) escritas. */
export interface PanelRow {
  xId: string | null;
  eId: string | null;
  r: string;
  e: string;
}

/** Radiómetro: irradiancia y iluminancia en la misma posición; eficacia luminosa (lm/W) escrita. */
export interface IrrRow {
  eeId: string | null;
  lxId: string | null;
  K: string;
}

/** Malus: aro del analizador y lectura; cociente (E − E_fondo)/(E(0°) − E_fondo) escrito. */
export interface MalusRow {
  ringId: string | null;
  eId: string | null;
  ratio: string;
}

/** Filtro: color, lectura con el filtro; transmitancia visual escrita. */
export interface FilterRow {
  color: string;
  eId: string | null;
  T: string;
}

export const CALC_FIELDS_F28 = ['d', 'slope', 'Prad', 'K', 'panelRatio', 'malus60', 'solarRatio'] as const;
export type CalcFieldF28 = (typeof CALC_FIELDS_F28)[number];
export const CALC_UNIT_F28: Record<CalcFieldF28, string> = { d: 'µm', slope: '—', Prad: 'W', K: 'lm/W', panelRatio: '—', malus60: '—', solarRatio: '—' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F28: CalcFieldF28[] = ['d', 'slope', 'Prad'];

/** Unidades que se pueden declarar para la tabla de la distancia. */
export const UNITS_F28 = ['lx', 'W/m²'] as const;
/** Líneas que se pueden identificar en el espectro solar (y la verde del Hg). */
export const LINE_CHOICES_F28 = ['K', 'H', 'Hd', 'Hg', 'Hb', 'b', 'E', 'D', 'Ha', 'B', 'A'] as const;
export const FILTER_COLORS_F28 = ['red', 'green', 'blue'] as const;
export const QUESTIONS_F28 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF28 = (typeof QUESTIONS_F28)[number];
/** Opción múltiple 1: ¿qué pondera el luxómetro? */
export const MCQ1_OPTIONS_F28 = ['photopic', 'radiant', 'counts'] as const;
/** Opción múltiple 2: ¿qué magnitud mide el cabezal plano del sensor? */
export const MCQ2_OPTIONS_F28 = ['irradiance', 'radiance', 'power'] as const;

export const LINE_ROWS = 3;
export const DIST_ROWS = 5;
export const PANEL_ROWS = 2;
export const MALUS_ROWS = 4;
export const FILTER_ROWS = 3;

export interface F28Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF28, InstrumentRow>;
  setup: Record<SetupFieldF28, Entry>;
  calib: CalibRow;
  lineRows: LineRow[];
  distRows: DistRow[];
  bgId: string | null;
  unit: string;
  panelRows: PanelRow[];
  irr: IrrRow;
  malusRows: MalusRow[];
  filterRows: FilterRow[];
  calc: Record<CalcFieldF28, Entry>;
  mcq1: string;
  mcq2: string;
  contrastText: string;
  analysis: Record<QuestionF28, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const calibRow = (): CalibRow => ({ plusIds: [null, null, null], minusId: null, d: '' });
export const lineRow = (): LineRow => ({ aId: null, order: '', line: '', lambda: '' });
export const distRow = (): DistRow => ({ xId: null, oId: null, eId: null, range: '', r: '', e: '' });
export const panelRow = (): PanelRow => ({ xId: null, eId: null, r: '', e: '' });
export const irrRow = (): IrrRow => ({ eeId: null, lxId: null, K: '' });
export const malusRow = (): MalusRow => ({ ringId: null, eId: null, ratio: '' });
export const filterRow = (color = ''): FilterRow => ({ color, eId: null, T: '' });

export function emptyF28Notebook(): F28Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F28.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F28Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F28.map((k) => [k, entry()])) as F28Notebook['setup'],
    calib: calibRow(),
    lineRows: Array.from({ length: LINE_ROWS }, lineRow),
    distRows: Array.from({ length: DIST_ROWS }, distRow),
    bgId: null,
    unit: '',
    panelRows: Array.from({ length: PANEL_ROWS }, panelRow),
    irr: irrRow(),
    malusRows: Array.from({ length: MALUS_ROWS }, malusRow),
    filterRows: FILTER_COLORS_F28.map((c) => filterRow(c)),
    calc: Object.fromEntries(CALC_FIELDS_F28.map((k) => [k, entry()])) as F28Notebook['calc'],
    mcq1: '',
    mcq2: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F28.map((q) => [q, ''])) as F28Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF28 = (nb: F28Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
