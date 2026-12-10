/**
 * Evidencia de F14 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: desacoplar el émbolo o apagar el motor no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F14World } from '../../simulation/f14-world/types';
import { answered, answeredCountF14, isNum, CALC_WITH_U_F14, type F14Notebook } from './notebook';
import { dampedPairs, freePairs, freeSpeeds, kPairs, regimeSet, steadySet } from './expected-results';

export interface F14StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  /** Etapa 1: caracterizar sin pérdidas. */
  free: boolean;
  /** Etapa 2: activar el amortiguamiento. */
  damped: boolean;
  /** Etapa 3: comparar regímenes. */
  regimes: boolean;
  /** Etapa 4: forzar el sistema. */
  forced: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F14StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'free', 'damped', 'regimes', 'forced', 'stationClosed'];

export const INSPECT_REQUIRED_F14 = ['base01', 'rail01', 'glider01', 'spring01', 'damper01', 'motor01', 'ecc01', 'stops01', 'cover01', 'camera01', 'card01', 'accel01', 'force01', 'logger01'];

export function f14StageEvidence(w: F14World, nb: F14Notebook): F14StageFlags {
  const f = currentEvidenceF14(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF14(w: F14World, nb: F14Notebook): F14StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const c = w.camera;
  const C = nb.calc;
  const f0 = Math.sqrt(w.params.k / w.params.m) / (2 * Math.PI);
  const sweep = steadySet(w).map((r) => r.freq ?? 0);
  const reg = regimeSet(w);
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F14.every(ins),
    // Montaje: base asegurada, oscilador armado, topes firmes, cubierta cerrada, cámara en cero y calibrada, fuerza en cero.
    setupReady: w.baseSecured && w.glider.onRail && !w.glider.crashed && w.springAttached && w.stops.mounted && !w.stops.loose && w.coverClosed && c.connected && c.zeroed
      && c.calibrated && !c.card && w.force.connected && w.force.zeroed,
    // Etapa 1: dos agarres con posición y fuerza; un registro libre con crestas a ≥ 5 ciclos y una velocidad.
    free: kPairs(w).length >= 2 && freePairs(w).length >= 1 && freeSpeeds(w).length >= 1,
    // Etapa 2: un registro con el émbolo bien acoplado y dos crestas separadas.
    damped: dampedPairs(w).length >= 1,
    // Etapa 3: tres diales con asentamiento válido, alguno que oscila y alguno que no.
    regimes: reg.n >= 3 && reg.osc && reg.still,
    // Etapa 4: seis frecuencias en régimen estacionario, por debajo y por encima de la natural.
    forced: sweep.length >= 6 && Math.min(...sweep) < 0.9 * f0 && Math.max(...sweep) > 1.1 * f0,
    tables: nb.kRows.filter((r) => r.posId && r.forceId).length >= 3 && !!nb.free.aId && !!nb.free.bId && !!nb.free.vId && isNum(nb.free.T) && !!nb.damped.aId && !!nb.damped.bId
      && nb.regRows.filter((r) => r.settleId && r.cls).length >= 3 && nb.forcedRows.filter((r) => r.steadyId && isNum(r.Xpred)).length >= 6,
    calculations: (['k', 'f0', 'b', 'zeta', 'eRatio', 'heat', 'fPeak', 'P'] as const).every((k) => isNum(C[k].value)) && CALC_WITH_U_F14.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF14(nb) >= 3 && answered(nb.closure),
  };
}
