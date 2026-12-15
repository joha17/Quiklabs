/**
 * Evidencia de F28 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar una lámpara no borra lo que ya se midió. Nunca hay un evento «Siguiente». Toda
 * lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F28World } from '../../simulation/f28-world/types';
import { answered, answeredCountF28, isNum, CALC_FIELDS_F28, CALC_WITH_U_F28, type F28Notebook } from './notebook';
import { backgroundsF28, distanceSetF28, filterSetF28, hgCalibF28, irradiancesF28, malusSetF28, panelSetF28, solarLinesF28 } from './expected-results';

export interface F28StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  /** Etapa 1: calibrar la red con la verde del Hg (+1 ×3 y −1). */
  calibrated: boolean;
  /** Etapa 2: tres líneas de Fraunhofer del espectro solar etiquetado. */
  spectrum: boolean;
  /** Etapa 3: fondo, cinco distancias de la lámpara y dos del panel. */
  distance: boolean;
  /** Etapa 4: Malus (4 ángulos), tres filtros y el radiómetro. */
  optics: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F28StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'calibrated', 'spectrum', 'distance', 'optics', 'stationClosed'];

export const INSPECT_REQUIRED_F28 = [
  'hglamp01', 'slit01', 'collimator01', 'grating01', 'arm01', 'readout01', 'solar01', 'fiber01', 'rail01', 'bulb01', 'panel01', 'supply01', 'luxhead01', 'lux01', 'cap01',
  'pol1', 'pol2', 'filter01', 'lights01',
];

export function f28StageEvidence(w: F28World, nb: F28Notebook): F28StageFlags {
  const f = currentEvidenceF28(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF28(w: F28World, nb: F28Notebook): F28StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  const hg = hgCalibF28(w);
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F28.every(ins),
    // Montaje: detector encendido y con cero de oscuridad hecho sin luz; luxómetro encendido y con cero bajo la tapa.
    setupReady: !!w.evidence.darkZeroed && !!w.evidence.luxZeroed,
    calibrated: hg.plus.length >= 3 && hg.minus.length >= 1,
    spectrum: solarLinesF28(w).length >= 3 && !!w.evidence.solarLabel,
    distance: backgroundsF28(w).length >= 1 && distanceSetF28(w).length >= 5 && panelSetF28(w).length >= 2,
    optics: malusSetF28(w).length >= 4 && filterSetF28(w).length >= 3 && irradiancesF28(w).length >= 1,
    tables: nb.calib.plusIds.filter(Boolean).length >= 3 && !!nb.calib.minusId && isNum(nb.calib.d)
      && nb.lineRows.filter((r) => r.aId && isNum(r.lambda)).length >= 3
      && nb.distRows.filter((r) => r.xId && r.eId && isNum(r.r) && isNum(r.e)).length >= 5 && !!nb.bgId && !!nb.unit
      && nb.panelRows.filter((r) => r.xId && r.eId && isNum(r.e)).length >= 2
      && !!nb.irr.eeId && !!nb.irr.lxId && isNum(nb.irr.K)
      && nb.malusRows.filter((r) => r.ringId && r.eId && isNum(r.ratio)).length >= 4
      && nb.filterRows.filter((r) => r.eId && isNum(r.T)).length >= 3,
    calculations: CALC_FIELDS_F28.every((k) => isNum(C[k].value)) && CALC_WITH_U_F28.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF28(nb) >= 3 && answered(nb.closure),
  };
}
