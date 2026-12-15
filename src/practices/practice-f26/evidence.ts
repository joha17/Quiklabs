/**
 * Evidencia de F26 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: desarmar el lazo no borra lo que ya se midió. Nunca hay un evento «Siguiente». Toda
 * lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F26World } from '../../simulation/f26-world/types';
import { answered, answeredCountF26, isNum, CALC_FIELDS_F26, CALC_WITH_U_F26, type F26Notebook } from './notebook';
import { balanceDoneF26, capCheckedF26, chargeReadingsF26, trialsF26, validCapsF26, validIndsF26, validOhmsF26 } from './expected-results';

export interface F26StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  /** Osciloscopio encendido, masa en GND, pinza en cero y multímetro con las puntas anuladas. */
  setupReady: boolean;
  /** Etapa 1 (Verificar): C, L y R de la bobina medidos y el capacitor comprobado descargado. */
  verified: boolean;
  /** Etapa 2 (Armar): capacitor bipolar con presillas, bobina atornillada, punta en C y pinza en la rama de la bobina. */
  built: boolean;
  /** Etapa 3 (Cargar): tensión de carga medida con el voltímetro. */
  charged: boolean;
  /** Etapa 4 (Oscilar): tres registros del lazo con período válido, al menos dos configuraciones L·C. */
  oscillated: boolean;
  /** Etapa 5 (Balance): cuatro picos de v_C y el cuarto de período (v e i) de un mismo registro. */
  balance: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F26StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'verified', 'built', 'charged', 'oscillated', 'balance', 'stationClosed'];

export const INSPECT_REQUIRED_F26 = [
  'supply01', 'scope01', 'board01', 'switch01', 'c100u', 'c47u', 'ce100', 'l100m', 'l220m', 'lhr', 'dmm01', 'probes01', 'ch1p', 'gnd01', 'clamp01',
];

export function f26StageEvidence(w: F26World, nb: F26Notebook): F26StageFlags {
  const f = currentEvidenceF26(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF26(w: F26World, nb: F26Notebook): F26StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  const cap = w.slots.c;
  const ind = w.slots.l;
  const tr = trialsF26(w);
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F26.every(ins),
    setupReady: w.scope.on && w.scope.ground === 'GND' && w.clamp.zeroed && w.meter.nulled,
    verified: validCapsF26(w).length > 0 && validIndsF26(w).length > 0 && validOhmsF26(w).length > 0 && capCheckedF26(w),
    built: !!cap && !w.caps[cap].polarized && !w.caps[cap].damaged && w.clips && !!ind && !w.inds[ind].damaged && w.screws && !w.slots.cp
      && w.scope.ch1.tip === 'C' && w.scope.ground === 'GND' && w.clamp.at === 'L' && w.clamp.dir === 1,
    charged: chargeReadingsF26(w).length > 0,
    oscillated: tr.runs.length >= 3 && tr.configs.length >= 2,
    balance: balanceDoneF26(w),
    tables: !!nb.comp.cId && !!nb.comp.lId && !!nb.comp.rId && !!nb.comp.v0Id && nb.trials.filter((r) => r.periodId && isNum(r.f)).length >= 3
      && nb.decay.pkIds.filter(Boolean).length >= 4 && !!nb.quarter.vId && !!nb.quarter.iId && isNum(nb.quarter.UL),
    calculations: CALC_FIELDS_F26.every((k) => isNum(C[k].value)) && CALC_WITH_U_F26.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2 && !!nb.mcq3,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF26(nb) >= 3 && answered(nb.closure),
  };
}
