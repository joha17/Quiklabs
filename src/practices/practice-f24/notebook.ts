/**
 * §12 — libreta de F24. Cuadros: hipótesis; instrumentos (resolución, u_B, estado de calibración); montaje (N, A, B,
 * R de la bobina y R de la carga, escritos); fem frente a la rapidez ×3 (rpm del tacómetro, frecuencia, pico y V_rms
 * importados; ω escrita con su unidad, fem predicha y cociente V_rms/V_pico); comparación de N y de B (rpm y pico
 * importados; N, B y fem predicha escritas); carga (picos y pares abierto y con carga importados; tensión en bornes
 * predicha y diferencia de par); balance de energía (P_entrada, P_salida, I_rms y rpm importadas; pérdidas en el cobre,
 * rozamiento y eficiencia escritas); cálculos con incertidumbre; opción múltiple; contraste, análisis y cierre.
 */
import { answered, isNum, parseNum } from '../practice-f101/notebook';

export interface Entry {
  value: string;
  uncertainty: string;
  /** Lectura importada o null si se escribió a mano. */
  readingId: string | null;
}

export const INSTRUMENTS_F24 = ['voltmeter', 'scope', 'tacho', 'torque', 'probe'] as const;
export type InstrumentF24 = (typeof INSTRUMENTS_F24)[number];

export interface InstrumentRow {
  resolution: string;
  uncertainty: string;
  status: string;
}

/** Montaje: vueltas, área (m²), campo rotulado (T), resistencia de la bobina y de la carga (Ω). */
export const SETUP_FIELDS_F24 = ['n', 'area', 'b', 'rc', 'rl'] as const;
export type SetupFieldF24 = (typeof SETUP_FIELDS_F24)[number];
export const SETUP_UNIT_F24: Record<SetupFieldF24, string> = { n: '—', area: 'm²', b: 'T', rc: 'Ω', rl: 'Ω' };

/** Unidades que se pueden declarar para ω. */
export const OMEGA_UNITS_F24 = ['rad/s', 'rpm', 'Hz'] as const;

/** Fila de rapidez: rpm (tacómetro), frecuencia y pico (analizador) y V_rms (voltímetro); ω, fem predicha y V_rms/V_pico escritas. */
export interface SpeedRow {
  tachId: string | null;
  freqId: string | null;
  peakId: string | null;
  rmsId: string | null;
  omega: string;
  omegaUnit: string;
  epsPred: string;
  ratio: string;
}

/** Fila de comparación (otro N o el entrehierro ancho): rpm y pico importados; N, B y fem predicha escritas. */
export interface CompareRow {
  tachId: string | null;
  peakId: string | null;
  n: string;
  b: string;
  epsPred: string;
}

/** Carga: pico y par abiertos y con carga, de la misma rapidez; tensión en bornes predicha (V) y diferencia de par (N·m). */
export interface LoadRow {
  tachId: string | null;
  peakOpenId: string | null;
  peakLoadId: string | null;
  tauOpenId: string | null;
  tauLoadId: string | null;
  vPred: string;
  dTau: string;
}

/** Balance: potencias de entrada y salida, corriente eficaz y rpm de la misma captura; pérdidas y eficiencia escritas. */
export interface EnergyRow {
  pinId: string | null;
  poutId: string | null;
  irmsId: string | null;
  tachId: string | null;
  pcu: string;
  pfric: string;
  eta: string;
}

/** k = N·B·A (V·s/rad), pendiente de V_pico frente a ω (V·s/rad), V_rms/V_pico, eficiencia y pérdida por rozamiento (W). */
export const CALC_FIELDS_F24 = ['k', 'slope', 'ratio', 'eta', 'pfric'] as const;
export type CalcFieldF24 = (typeof CALC_FIELDS_F24)[number];
export const CALC_UNIT_F24: Record<CalcFieldF24, string> = { k: 'V·s/rad', slope: 'V·s/rad', ratio: '—', eta: '—', pfric: 'W' };
/** Celdas de cálculo que exigen incertidumbre. */
export const CALC_WITH_U_F24: CalcFieldF24[] = ['k', 'slope', 'eta'];

export const QUESTIONS_F24 = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;
export type QuestionF24 = (typeof QUESTIONS_F24)[number];
/** Opción múltiple 1: con el rotor detenido en el campo, ¿cuánto vale la fem? */
export const MCQ1_OPTIONS_F24 = ['zero', 'last', 'max'] as const;
/** Opción múltiple 2: al cerrar la carga a la misma rapidez, ¿qué pasa con el par que hace la mano? */
export const MCQ2_OPTIONS_F24 = ['more', 'same', 'less'] as const;

export const SPEED_ROWS = 3;

export interface F24Notebook {
  hypothesis: { question: string; prediction: string };
  instruments: Record<InstrumentF24, InstrumentRow>;
  setup: Record<SetupFieldF24, Entry>;
  speedRows: SpeedRow[];
  nRow: CompareRow;
  bRow: CompareRow;
  loadRow: LoadRow;
  energyRow: EnergyRow;
  calc: Record<CalcFieldF24, Entry>;
  mcq1: string;
  mcq2: string;
  contrastText: string;
  analysis: Record<QuestionF24, string>;
  closure: string;
  history: Array<{ t: number; field: string; from: string; to: string }>;
}

export const entry = (): Entry => ({ value: '', uncertainty: '', readingId: null });
export const speedRow = (): SpeedRow => ({ tachId: null, freqId: null, peakId: null, rmsId: null, omega: '', omegaUnit: '', epsPred: '', ratio: '' });
export const compareRow = (): CompareRow => ({ tachId: null, peakId: null, n: '', b: '', epsPred: '' });
export const loadRow = (): LoadRow => ({ tachId: null, peakOpenId: null, peakLoadId: null, tauOpenId: null, tauLoadId: null, vPred: '', dTau: '' });
export const energyRow = (): EnergyRow => ({ pinId: null, poutId: null, irmsId: null, tachId: null, pcu: '', pfric: '', eta: '' });

export function emptyF24Notebook(): F24Notebook {
  return {
    hypothesis: { question: '', prediction: '' },
    instruments: Object.fromEntries(INSTRUMENTS_F24.map((k) => [k, { resolution: '', uncertainty: '', status: '' }])) as F24Notebook['instruments'],
    setup: Object.fromEntries(SETUP_FIELDS_F24.map((k) => [k, entry()])) as F24Notebook['setup'],
    speedRows: Array.from({ length: SPEED_ROWS }, speedRow),
    nRow: compareRow(),
    bRow: compareRow(),
    loadRow: loadRow(),
    energyRow: energyRow(),
    calc: Object.fromEntries(CALC_FIELDS_F24.map((k) => [k, entry()])) as F24Notebook['calc'],
    mcq1: '',
    mcq2: '',
    contrastText: '',
    analysis: Object.fromEntries(QUESTIONS_F24.map((q) => [q, ''])) as F24Notebook['analysis'],
    closure: '',
    history: [],
  };
}

export { parseNum, isNum, answered };
export const answeredCountF24 = (nb: F24Notebook) => (Object.values(nb.analysis) as string[]).filter(answered).length;
