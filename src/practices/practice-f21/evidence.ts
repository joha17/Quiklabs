/**
 * Evidencia de F21 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: guardar el imán o apagar la fuente no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F21World } from '../../simulation/f21-world/types';
import { answered, answeredCountF21, isNum, CALC_FIELDS_F21, CALC_WITH_U_F21, type F21Notebook } from './notebook';
import { coilISetF21, coilNSetF21, earthSetF21, mapPointsF21, superPointsF21 } from './expected-results';

export interface F21StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  /** Etapa 1: campo terrestre (rumbo, inclinación y tres componentes). */
  earth: boolean;
  /** Etapa 2: mapa del imán (seis puntos con Bx y By). */
  map: boolean;
  /** Etapa 3: superposición (brújula y sonda en dos puntos). */
  superposition: boolean;
  /** Etapa 4: B contra I (cuatro corrientes, una invertida). */
  coilI: boolean;
  /** Etapa 5: B contra N (tres números de vueltas). */
  coilN: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F21StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'earth', 'map', 'superposition', 'coilI', 'coilN', 'stationClosed'];

export const INSPECT_REQUIRED_F21 = [
  'compass01', 'tray01', 'magnet01', 'grid01', 'probe1', 'iron01', 'teslameter01', 'dip01', 'frame01', 'probe2', 'spool01', 'thermo01', 'ammeter01', 'reverser01', 'supply01',
];

export function f21StageEvidence(w: F21World, nb: F21Notebook): F21StageFlags {
  const f = currentEvidenceF21(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF21(w: F21World, nb: F21Notebook): F21StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  const e = earthSetF21(w);
  const ci = coilISetF21(w);
  const E = nb.earth;
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F21.every(ins),
    // Montaje: tablero nivelado, teslámetro encendido, sondas conectadas con cero absoluto (funda), fundas fuera,
    // bobina con vueltas y los dos extremos en sus bornes.
    setupReady: w.gridLevel && w.tesla.on && w.probes.p1.connected && w.probes.p2.connected && !!w.evidence['zeroAbs:p1'] && !!w.evidence['zeroAbs:p2']
      && !w.probes.p1.sleeve && !w.probes.p2.sleeve && w.coil.leadA && w.coil.leadB && w.coil.sides >= 4,
    earth: e.heading && e.dip && e.x && e.y && e.z,
    map: mapPointsF21(w) >= 6,
    superposition: superPointsF21(w) >= 2,
    coilI: ci.n >= 4 && ci.negative,
    coilN: coilNSetF21(w) >= 3,
    tables: !!E.hId && !!E.dId && !!E.bxId && !!E.byId && !!E.bzId && isNum(E.bh)
      && nb.mapRows.filter((r) => r.bxId && r.byId && isNum(r.mag)).length >= 6 && !!nb.axial.aId && !!nb.axial.bId && isNum(nb.axial.ratio)
      && nb.superRows.filter((r) => r.hId && r.bId && isNum(r.bComp)).length >= 2
      && nb.coilIRows.filter((r) => r.iId && r.bId && isNum(r.bCoil)).length >= 4 && nb.coilNRows.filter((r) => r.nId && r.bId && isNum(r.bCoil)).length >= 3,
    calculations: CALC_FIELDS_F21.every((k) => isNum(C[k].value)) && CALC_WITH_U_F21.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF21(nb) >= 3 && answered(nb.closure),
  };
}
