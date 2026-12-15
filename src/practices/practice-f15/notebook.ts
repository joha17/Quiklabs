/**
 * §12 — libreta de F15. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (largo de la
 * muestra y del tubo, escritos); calibración de la cuerda (tensión, masa de la muestra y largo importados; μ, v y f₁
 * predichas escritas); pulso (posiciones de los sensores, llegadas y reflejo importados; polaridad elegida; Δt y v
 * escritas); ondas estacionarias ×3 (frecuencia y amplitudes en vientre y nodo importadas; n, λ y v escritas); sonido
 * ×2 (temperatura, posiciones del micrófono y llegadas importadas; c y c predicha escritas); pulsaciones (frecuencias y
 * máximos de la envolvente importados; N y f_p escritas); cálculos con incertidumbre; opción múltiple; contraste,
 * análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F15 = ['dyn', 'balance', 'ruler', 'sensor', 'logger', 'generator', 'thermo', 'mic'] as const;
export type InstrumentF15 = (typeof INSTRUMENTS_F15)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: largo de la muestra pesada (m) y largo del tubo (m), escritos. */
export const SETUP_FIELDS_F15 = ['ell', 'tubeL'] as const;
export type SetupFieldF15 = (typeof SETUP_FIELDS_F15)[number];
export const SETUP_UNIT_F15: Record<SetupFieldF15, string> = { ell: 'm', tubeL: 'm' };

/** Calibración de la cuerda: tensión, masa de la muestra y largo entre abrazaderas importados; μ (kg/m), v (m/s) y f₁ (Hz) escritas. */
export interface CalibRow {
  tId: string | null;
  mId: string | null;
  lId: string | null;
  mu: string;
  vPred: string;
  f1Pred: string;
}

/** Pulso: posiciones de los sensores (regla) y llegadas al sensor 1, al 2 y del reflejo; polaridad del reflejo; Δt (s) y v (m/s). */
export interface PulseRow {
  x1Id: string | null;
  x2Id: string | null;
  aId: string | null;
  bId: string | null;
  rId: string | null;
  reflection: string;
  dt: string;
  v: string;
}

/** Onda estacionaria: frecuencia del generador y amplitudes en un vientre y en un nodo; modo n, λ (m) y v (m/s) escritos. */
export interface StandRow {
  fId: string | null;
  aId: string | null;
  bId: string | null;
  n: string;
  lambda: string;
  v: string;
}

/** Sonido: temperatura, dos posiciones del micrófono (regla de la varilla) y sus llegadas; c y c predicha (m/s) escritas. */
export interface SoundRow {
  tempId: string | null;
  d1Id: string | null;
  d2Id: string | null;
  t1Id: string | null;
  t2Id: string | null;
  c: string;
  cPred: string;
}

/** Pulsaciones: frecuencia de cada diapasón solo y dos máximos de la envolvente; N y f_p (Hz) escritas. */
export interface BeatsRow {
  f1Id: string | null;
  f2Id: string | null;
  aId: string | null;
  bId: string | null;
  N: string;
  fBeat: string;
}

export const CALC_FIELDS_F15 = ['mu', 'v', 'vStand', 'c', 'dcdT', 'fTube', 'fBeat', 'eRatio'] as const;
export type CalcFieldF15 = (typeof CALC_FIELDS_F15)[number];
export const CALC_UNIT_F15: Record<CalcFieldF15, string> = { mu: 'kg/m', v: 'm/s', vStand: 'm/s', c: 'm/s', dcdT: 'm/(s·°C)', fTube: 'Hz', fBeat: 'Hz', eRatio: '—' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F15: CalcFieldF15[] = ['mu', 'v', 'c', 'fBeat'];

export const REFLECTIONS_F15 = ['inverted', 'upright'] as const;
export const QUESTIONS_F15 = ['q1', 'q2', 'q3', 'q4'] as const;
export type QuestionF15 = (typeof QUESTIONS_F15)[number];
/** Opción múltiple 1: al golpear más fuerte un diapasón, ¿qué cambia en el micrófono? */
export const MCQ1_OPTIONS_F15 = ['amplitude', 'frequency', 'speed'] as const;
/** Opción múltiple 2: ¿cómo se mueve el aire dentro del tubo al pasar el clic? */
export const MCQ2_OPTIONS_F15 = ['longitudinal', 'transverse', 'still'] as const;

export const STAND_ROWS = 3;
export const SOUND_ROWS = 2;

export interface F15Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF15, InstrumentRow>;
  setup: Record<SetupFieldF15, Entry>;
  calib: CalibRow;
  pulse: PulseRow;
  standRows: StandRow[];
  soundRows: SoundRow[];
  beats: BeatsRow;
  calc: Record<CalcFieldF15, Entry>;
  mcq1: string;
  mcq2: string;
  contrastText: string;
  analysis: Record<QuestionF15, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const calibRow = (): CalibRow => ({ tId: null, mId: null, lId: null, mu: '', vPred: '', f1Pred: '' });
export const pulseRow = (): PulseRow => ({ x1Id: null, x2Id: null, aId: null, bId: null, rId: null, reflection: '', dt: '', v: '' });
export const standRow = (): StandRow => ({ fId: null, aId: null, bId: null, n: '', lambda: '', v: '' });
export const soundRow = (): SoundRow => ({ tempId: null, d1Id: null, d2Id: null, t1Id: null, t2Id: null, c: '', cPred: '' });
export const beatsRow = (): BeatsRow => ({ f1Id: null, f2Id: null, aId: null, bId: null, N: '', fBeat: '' });

export function emptyF15Notebook(): F15Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F15.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F15Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F15.map((k) => [k, entry()])) as F15Notebook['setup'],
    calib: calibRow(),
    pulse: pulseRow(),
    standRows: Array.from({ length: STAND_ROWS }, standRow),
    soundRows: Array.from({ length: SOUND_ROWS }, soundRow),
    beats: beatsRow(),
    calc: Object.fromEntries(CALC_FIELDS_F15.map((k) => [k, entry()])) as F15Notebook['calc'],
    mcq1: '',
    mcq2: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F15.map((q) => [q, ''])) as F15Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF15 = (nb: F15Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
