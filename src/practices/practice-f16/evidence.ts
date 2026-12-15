/**
 * Evidencia de F16 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar la plancha o la fuente no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F16World } from '../../simulation/f16-world/types';
import { answered, answeredCountF16, isNum, CALC_FIELDS_F16, CALC_WITH_U_F16, type F16Notebook } from './notebook';
import { condBarsF16, mixMetalsF16, validMasses, validProbe, validThermo, validVolumes } from './expected-results';

export interface F16StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  /** Etapa 1: sondas con cero y pendiente, masa del vaso y del agua, referencia del baño. */
  calibrated: boolean;
  /** Etapa 2: un ensayo de mezcla montado (agua inicial, metal caliente y bloque dentro). */
  mix: boolean;
  /** Etapa 3: equilibrio válido con los dos metales. */
  equilibrium: boolean;
  /** Etapa 4: conducción en las dos barras con dos retardos válidos cada una. */
  conduction: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F16StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'calibrated', 'mix', 'equilibrium', 'conduction', 'stationClosed'];

export const INSPECT_REQUIRED_F16 = [
  'hotplate01', 'bath01', 'thermo01', 'ice01', 'tongs01', 'rack01', 'probe1', 'probe2', 'blockRack01', 'blockAl', 'blockCu', 'cal01', 'cup01', 'lid01', 'stirrer01', 'meter01',
  'balance01', 'cyl01', 'jug01', 'waste01', 'barAl', 'barCu', 'source01', 'tc1', 'tc2', 'tc3', 'ruler01', 'logger01',
];

export function f16StageEvidence(w: F16World, nb: F16Notebook): F16StageFlags {
  const f = currentEvidenceF16(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF16(w: F16World, nb: F16Notebook): F16StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const pr = w.probes;
  const C = nb.calc;
  const mixTrials = (t: string) => new Set(validProbe(w, t).map((r) => r.setup?.trial));
  const water0 = mixTrials('water0');
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F16.every(ins),
    // Montaje: sondas conectadas, soportes de las barras trabados, termopares conectados y en cero, balanza tarada.
    setupReady: pr.probe1.connected && pr.probe2.connected && w.bars.barAl.locked && w.bars.barCu.locked && Object.values(w.tcs).every((t) => t.connected)
      && !!w.evidence.tcZeroed && !!w.evidence.balanceTared,
    calibrated: !!w.evidence['zero:probe1'] && !!w.evidence['span:probe1'] && !!w.evidence['zero:probe2'] && !!w.evidence['span:probe2']
      && validMasses(w, 'cup').length >= 1 && validMasses(w, 'water').length >= 1 && validThermo(w).length >= 1 && validVolumes(w).length >= 1,
    mix: validProbe(w, 'metal').length >= 1 && water0.size >= 1 && (w.mix.inAt >= 0 || validProbe(w, 'mix').length >= 1),
    equilibrium: mixMetalsF16(w).length >= 2,
    conduction: condBarsF16(w).length >= 2,
    tables: !!nb.calib.cupId && !!nb.calib.iceId && !!nb.calib.refId && isNum(nb.calib.Ccal)
      && nb.mixRows.filter((r) => r.metal && r.mmId && r.mwId && r.tw0Id && r.tm0Id && r.teqId && isNum(r.c)).length >= 2
      && nb.condRows.filter((r) => r.bar && r.x1Id && r.x2Id && r.t1Id && r.t2Id && isNum(r.grad) && isNum(r.q)).length >= 2,
    calculations: CALC_FIELDS_F16.every((k) => isNum(C[k].value)) && CALC_WITH_U_F16.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2 && !!nb.mcq3,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF16(nb) >= 3 && answered(nb.closure),
  };
}
