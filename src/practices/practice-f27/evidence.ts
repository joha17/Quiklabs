/**
 * Evidencia de F27 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar el generador o desarmar el circuito no borra lo que ya se midió. Nunca hay un
 * evento «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F27World } from '../../simulation/f27-world/types';
import { answered, answeredCountF27, isNum, CALC_FIELDS_F27, CALC_WITH_U_F27, type F27Notebook } from './notebook';
import { builtSetupF27, lcrMeasuredF27, swapDoneF27, sweepCoverageF27, transientRunsF27 } from './expected-results';
import { setupOfF27 } from '../../simulation/f27-world/world';

export interface F27StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  /** Preparación: LCR compensado, pinza de masa en GND, cable en IN y CH2 sin invertir. */
  setupReady: boolean;
  /** Etapa 1 (predecir): R, L y C medidos con el LCR compensado. */
  predicted: boolean;
  /** Etapa 2 (montar): RLC serie armado con CH1 en IN y CH2 en N2 sobre el resistor. */
  built: boolean;
  /** Etapa 3 (barrido): siete frecuencias o más con la misma amplitud, a los dos lados de f₀ y una cerca, con cinco fases. */
  swept: boolean;
  /** Etapa 4 (transitorio): un registro con la cuadrada y tres cursores sobre el timbre de V_R. */
  transient: boolean;
  /** Etapa 5 (cierre): V_R en f₀ con L y C permutados. */
  swapped: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F27StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'predicted', 'built', 'swept', 'transient', 'swapped', 'stationClosed'];

export const INSPECT_REQUIRED_F27 = [
  'gen01', 'scope01', 'board01', 'lead01', 'key01', 'r10', 'r100', 'r680', 'r2k2', 'jw1', 'l100m', 'c100n', 'c220n', 'c10u', 'jw2', 'lcr01', 'dmm01', 'leads01', 'ch1p', 'ch2p', 'gnd01',
];

export function f27StageEvidence(w: F27World, nb: F27Notebook): F27StageFlags {
  const f = currentEvidenceF27(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF27(w: F27World, nb: F27Notebook): F27StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  const lcr = lcrMeasuredF27(w);
  const cov = sweepCoverageF27(w);
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F27.every(ins),
    setupReady: w.lcr.zeroed && w.scope.ground === 'GND' && w.lead === 'IN' && !w.scope.inv,
    predicted: lcr.R && lcr.L && lcr.C,
    built: builtSetupF27(w, setupOfF27(w)) && w.scope.ch1.tip === 'IN' && w.scope.ch2.tip === 'N2' && !w.scope.ch1.x10 && !w.scope.ch2.x10,
    swept: cov.n >= 7 && cov.below >= 2 && cov.above >= 2 && cov.near >= 1 && cov.phases >= 5,
    transient: transientRunsF27(w).length >= 1,
    swapped: swapDoneF27(w),
    tables: !!nb.comp.rId && !!nb.comp.lId && !!nb.comp.cId && nb.sweepRows.filter((r) => r.fId && r.vrId && isNum(r.irms)).length >= 7
      && nb.resIds.filter(Boolean).length >= 3 && nb.transient.pIds.filter(Boolean).length >= 3 && isNum(nb.transient.td) && !!nb.swapId,
    calculations: CALC_FIELDS_F27.every((k) => isNum(C[k].value)) && CALC_WITH_U_F27.every((k) => isNum(C[k].uncertainty)) && !!nb.f0Unit,
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2 && !!nb.mcq3,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF27(nb) >= 3 && answered(nb.closure),
  };
}
