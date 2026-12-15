/**
 * §12 — libreta de F19. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (valor
 * rotulado y tolerancia del componente de la curva, escritos); examen de conexiones (continuidad de una tira y de un
 * bus, R de cada componente fuera del circuito, importadas); curva del primer resistor (5 filas: V e I importadas,
 * P escrita); curva del segundo resistor (5 filas); lámpara (6 filas: V e I importadas, R y T del filamento escritas);
 * temperatura del resistor importada; cálculos con incertidumbre; opción múltiple; contraste, análisis y cierre.
 */
import type { CompId } from '../../simulation/f19-world/types';
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F19 = ['dmmV', 'dmmA', 'dmmOhm', 'supply', 'thermo'] as const;
export type InstrumentF19 = (typeof INSTRUMENTS_F19)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: valor rotulado (Ω, código de colores) y tolerancia (%) del resistor de la curva, escritos. */
export const SETUP_FIELDS_F19 = ['rNom', 'tol'] as const;
export type SetupFieldF19 = (typeof SETUP_FIELDS_F19)[number];
export const SETUP_UNIT_F19: Record<SetupFieldF19, string> = { rNom: 'Ω', tol: '%' };

/** Examen: continuidad de una tira y de un bus, y R de cada componente fuera del circuito (lecturas del óhmetro). */
export interface ExamineRow {
  contId: string | null;
  busId: string | null;
  r0: Record<CompId, string | null>;
}

/** Fila de una curva: tensión e intensidad importadas, potencia (W) escrita. */
export interface CurveRow {
  vId: string | null;
  iId: string | null;
  p: string;
}

/** Curva de un resistor: componente elegido y sus filas. */
export interface CurveTable {
  comp: string;
  rows: CurveRow[];
}

/** Fila de la lámpara: V e I importadas; R = V/I (Ω) y temperatura del filamento (°C) escritas. */
export interface LampRow {
  vId: string | null;
  iId: string | null;
  r: string;
  tFil: string;
}

export const CALC_FIELDS_F19 = ['rFit', 'rFit2', 'dev', 'pMax', 'rHot', 'tHot'] as const;
export type CalcFieldF19 = (typeof CALC_FIELDS_F19)[number];
export const CALC_UNIT_F19: Record<CalcFieldF19, string> = { rFit: 'Ω', rFit2: 'Ω', dev: '%', pMax: 'W', rHot: 'Ω', tHot: '°C' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F19: CalcFieldF19[] = ['rFit', 'rFit2', 'pMax'];

export const QUESTIONS_F19 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF19 = (typeof QUESTIONS_F19)[number];
/** Opción múltiple 1: ¿qué tipo de conductor es la lámpara? */
export const MCQ1_OPTIONS_F19 = ['ohmic', 'nonOhmic', 'negative'] as const;
/** Opción múltiple 2: con el voltímetro sobre el resistor y el amperímetro antes del nodo, ¿qué corriente mide el amperímetro? */
export const MCQ2_OPTIONS_F19 = ['resistor', 'resistorPlusVoltmeter', 'voltmeterOnly'] as const;
export const COMP_CHOICES_F19 = ['r10', 'r50', 'r100'] as const;

export const CURVE_ROWS = 5;
export const LAMP_ROWS = 6;
/** Coeficiente de temperatura del tungsteno que da la guía (1/K). */
export const ALPHA_W = 0.0045;

export interface F19Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF19, InstrumentRow>;
  setup: Record<SetupFieldF19, Entry>;
  examine: ExamineRow;
  curve: CurveTable;
  second: CurveTable;
  lamp: LampRow[];
  tempId: string | null;
  calc: Record<CalcFieldF19, Entry>;
  mcq1: string;
  mcq2: string;
  contrastText: string;
  analysis: Record<QuestionF19, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const curveRow = (): CurveRow => ({ vId: null, iId: null, p: '' });
export const lampRow = (): LampRow => ({ vId: null, iId: null, r: '', tFil: '' });
export const curveTable = (): CurveTable => ({ comp: '', rows: Array.from({ length: CURVE_ROWS }, curveRow) });

export function emptyF19Notebook(): F19Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F19.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F19Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F19.map((k) => [k, entry()])) as F19Notebook['setup'],
    examine: { contId: null, busId: null, r0: { r10: null, r50: null, r100: null, lamp: null } },
    curve: curveTable(),
    second: curveTable(),
    lamp: Array.from({ length: LAMP_ROWS }, lampRow),
    tempId: null,
    calc: Object.fromEntries(CALC_FIELDS_F19.map((k) => [k, entry()])) as F19Notebook['calc'],
    mcq1: '',
    mcq2: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F19.map((q) => [q, ''])) as F19Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF19 = (nb: F19Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
