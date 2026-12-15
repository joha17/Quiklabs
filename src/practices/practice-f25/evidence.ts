/**
 * Evidencia de F25 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar la fuente o desarmar el circuito no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F25World } from '../../simulation/f25-world/types';
import { answered, answeredCountF25, isNum, CALC_FIELDS_F25, CALC_WITH_U_F25, type F25Notebook } from './notebook';
import { decayConfigsF25, ohmedPartsF25, riseConfigsF25 } from './expected-results';

export interface F25StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  /** Preparación: osciloscopio encendido, sonda de corriente enchufada, en cero sin corriente y calibrada. */
  setupReady: boolean;
  /** Etapa 1 (diseñar): bobina y resistor medidos con el óhmetro, diodo de supresión enchufado en su sentido. */
  designed: boolean;
  /** Etapa 2 (conectar): lazo completo con el sensor en su sentido, sonda diferencial sobre la bobina y canal 2 enchufado. */
  connected: boolean;
  /** Etapa 3 (encender): tres ascensos válidos con el mismo montaje. */
  energized: boolean;
  /** Etapa 4 (descargar): extinciones válidas con dos resistores. */
  discharged: boolean;
  /** Etapa 5 (cerrar): fuente apagada y la bobina sin corriente, puesto cerrado. */
  stationClosed: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F25StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'designed', 'connected', 'energized', 'discharged', 'stationClosed'];

export const INSPECT_REQUIRED_F25 = [
  'supply01', 'scope01', 'board01', 'switch01', 'r1', 'r5', 'r10', 'jumper01', 'cs01', 'l300', 'l150', 'lsat', 'd01', 'dmm01', 'probes01', 'ch1p', 'ch2c',
];

export function f25StageEvidence(w: F25World, nb: F25Notebook): F25StageFlags {
  const f = currentEvidenceF25(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF25(w: F25World, nb: F25Notebook): F25StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  const ohmed = ohmedPartsF25(w);
  const coil = w.slots.l;
  const rs = w.slots.rs;
  const diodeOk = w.slots.d === 'd01' && !w.diodeReversed;
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F25.every(ins),
    setupReady: w.scope.on && w.scope.ch2.plugged && w.probeZeroed && !w.evidence.badZero && w.probeCalibrated,
    designed: !!coil && ohmed.includes(coil) && !!rs && rs !== 'jumper01' && ohmed.includes(rs) && diodeOk,
    connected: w.slots.sense === 'cs01' && !w.senseReversed && !!rs && rs !== 'jumper01' && !!coil && diodeOk && w.scope.ch1.at === 'L' && !w.scope.ch1.reversed && w.scope.ch2.plugged,
    energized: riseConfigsF25(w).length >= 1,
    discharged: new Set(decayConfigsF25(w).map((c) => c.split('|')[0])).size >= 2,
    stationClosed: !!w.evidence.stationClosed,
    tables: !!nb.comp.rLId && !!nb.comp.rId && nb.riseRows.filter((r) => r.crossId && isNum(r.tau)).length >= 3 && !!nb.steady.vLId && !!nb.steady.vRId
      && nb.decayRows.filter((r) => r.crossId && isNum(r.tau)).length >= 2,
    calculations: CALC_FIELDS_F25.every((k) => isNum(C[k].value) && !!C[k].unit) && CALC_WITH_U_F25.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2 && !!nb.mcq3,
    reflection: answeredCountF25(nb) >= 3 && answered(nb.closure),
  };
}
