/**
 * Evidencia de F24 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: detener el rotor o apagar un instrumento no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F24World } from '../../simulation/f24-world/types';
import { answered, answeredCountF24, isNum, CALC_FIELDS_F24, CALC_WITH_U_F24, type F24Notebook } from './notebook';
import { compareSetF24, energyRunsF24, speedSetF24 } from './expected-results';

export interface F24StageFlags {
  ppeReady: boolean;
  /** Etapa 1: inspección completa, cárter trabado y eje y escobillas revisados con el rotor bloqueado y sin carga. */
  instrumentsInspected: boolean;
  /** Etapa 2: carga montada y sujeta, instrumentos conectados, cero del par y rotor declarado. */
  setupReady: boolean;
  /** Etapa 3: fem a tres rapideces distintas con el montaje de referencia. */
  spin: boolean;
  /** Etapa 4: otro N, el entrehierro ancho y el par de oposición con carga. */
  compare: boolean;
  /** Etapa 5: balance de potencia con carga. */
  energy: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F24StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'spin', 'compare', 'energy', 'stationClosed'];

export const INSPECT_REQUIRED_F24 = [
  'base01', 'crank01', 'torque01', 'guard01', 'rotor01', 'magnets01', 'brushes01', 'brake01', 'pin01', 'tacho01', 'terminals01', 'probe01', 'load01', 'vm01', 'scope01', 'rack01',
];

export function f24StageEvidence(w: F24World, nb: F24Notebook): F24StageFlags {
  const f = currentEvidenceF24(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

/** Montaje listo para girar (etapa 2). */
export function setupReadyF24(w: F24World): boolean {
  const c = w.circuit;
  return c.loadWired && c.clamped && w.voltmeter.on && w.voltmeter.leads && w.voltmeter.mode === 'AC' && w.probe.clamped && w.probe.dir === 1 && w.torque.zeroed
    && w.tacho.on && w.scope.on && w.scope.rotorN === w.rotor.n && c.brushes === 'down' && !c.tripped && w.guard.closed && w.guard.latched && !w.magnets.flipped;
}

function currentEvidenceF24(w: F24World, nb: F24Notebook): F24StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  const cmp = compareSetF24(w);
  const sp = nb.speedRows.filter((r) => r.tachId && r.peakId && isNum(r.omega) && isNum(r.epsPred)).length;
  const L = nb.loadRow;
  const E = nb.energyRow;
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F24.every(ins) && !!w.evidence['lockedInspect:rotor01'] && !!w.evidence['lockedInspect:brushes01'] && w.guard.closed && w.guard.latched,
    setupReady: setupReadyF24(w),
    spin: speedSetF24(w).length >= 3,
    compare: cmp.otherN && cmp.wide && cmp.opposition,
    energy: energyRunsF24(w).length >= 1,
    tables: sp >= 3 && !!nb.nRow.peakId && isNum(nb.nRow.epsPred) && !!nb.bRow.peakId && isNum(nb.bRow.epsPred) && !!L.peakOpenId && !!L.peakLoadId && !!L.tauOpenId && !!L.tauLoadId
      && isNum(L.vPred) && isNum(L.dTau) && !!E.pinId && !!E.poutId && isNum(E.eta),
    calculations: CALC_FIELDS_F24.every((k) => isNum(C[k].value)) && CALC_WITH_U_F24.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF24(nb) >= 3 && answered(nb.closure),
  };
}
