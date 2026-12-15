/**
 * Evidencia de F30 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar el láser o cambiar de módulo no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F30World } from '../../simulation/f30-world/types';
import { answered, answeredCountF30, isNum, CALC_FIELDS_F30, CALC_WITH_U_F30, type F30Notebook } from './notebook';
import { alignedF30, distanceSetF30, doubleSetF30, singleSetF30 } from './expected-results';

export interface F30StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  /** Etapa 1: haz alineado con el eje del carril. */
  aligned: boolean;
  /** Etapa 2: rendija simple con dos anchos. */
  single: boolean;
  /** Etapa 3: doble rendija con dos configuraciones (par o λ). */
  double: boolean;
  /** Etapa 4: un mismo par y λ a tres distancias. */
  distance: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F30StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'aligned', 'single', 'double', 'distance', 'stationClosed'];

export const INSPECT_REQUIRED_F30 = ['rail01', 'laser01', 'holder01', 'single01', 'double01', 'screen01', 'det01', 'meter01', 'case01', 'lights01', 'tape01'];

export function f30StageEvidence(w: F30World, nb: F30Notebook): F30StageFlags {
  const f = currentEvidenceF30(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF30(w: F30World, nb: F30Notebook): F30StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F30.every(ins),
    // Montaje: fotodiodo conectado y al derecho, fotómetro encendido y en cero a oscuras, carro trabado, láser encendido.
    setupReady: w.det.connected && !w.det.reversed && w.meter.on && w.meter.zeroed && w.meter.zeroOk && !!w.evidence.zeroDark && !w.lights.on && w.screen.locked && w.source.on,
    aligned: alignedF30(w),
    single: singleSetF30(w).length >= 2,
    double: doubleSetF30(w).length >= 2,
    distance: distanceSetF30(w).length >= 3,
    tables: !!nb.align.nearId && !!nb.align.farId
      && nb.singleRows.filter((r) => r.plusId && r.minusId && r.dId && isNum(r.a)).length >= 2
      && nb.doubleRows.filter((r) => r.plusId && r.minusId && r.dId && isNum(r.d)).length >= 2
      && nb.distRows.filter((r) => r.plusId && r.minusId && r.dId && isNum(r.dy)).length >= 3,
    calculations: CALC_FIELDS_F30.every((k) => isNum(C[k].value)) && CALC_WITH_U_F30.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2 && !!nb.mcq3,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF30(nb) >= 3 && answered(nb.closure),
  };
}
