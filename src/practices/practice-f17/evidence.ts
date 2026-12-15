/**
 * Evidencia de F17 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: descargar las esferas o apagar la fuente no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F17World } from '../../simulation/f17-world/types';
import { answered, answeredCountF17, isNum, CALC_FIELDS_F17, CALC_WITH_U_F17, MCQ_KEYS_F17, type F17Notebook } from './notebook';
import { coulombSeriesF17, mapSetF17, superpositionSetF17, validCharges, validRulers } from './expected-results';

export interface F17StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  /** Etapa 1: calibrar la sonda de fuerza (cero sin carga, pesa patrón) y leer la regla. */
  calibrated: boolean;
  /** Etapa 2: al menos tres F(r) con las mismas cargas. */
  coulomb: boolean;
  /** Etapa 3: fuerza sobre la carga de prueba con dos y con tres fuentes en el mismo punto. */
  superposition: boolean;
  /** Etapa 4: mapa de equipotenciales (≥ 9 puntos, ≥ 2 filas, misma frontera). */
  map: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F17StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'calibrated', 'coulomb', 'superposition', 'map', 'stationClosed'];

export const INSPECT_REQUIRED_F17 = [
  'gen01', 'wand01', 'ground01', 'base01', 'force01', 'sphereA', 'sphereB', 'ruler01', 'shield01', 'calmass01', 'caliper01', 'board01', 'c1', 'c2', 'c3', 'probe01', 'vprobe01',
  'electrometer01', 'probemeter01', 'paper01', 'elecL', 'elecR', 'tip01', 'source01', 'meter01',
];

export function f17StageEvidence(w: F17World, nb: F17Notebook): F17StageFlags {
  const f = currentEvidenceF17(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

/** Montaje del papel: «+» y «−» en electrodos distintos, COM en el electrodo «−» y voltímetro en V. */
export const paperWiredF17 = (w: F17World) => {
  const { elecL, elecR } = w.supply.wires;
  return !!elecL && !!elecR && elecL !== elecR && !!w.meter.com && w.supply.wires[w.meter.com] === '-' && w.meter.mode === 'V';
};

function currentEvidenceF17(w: F17World, nb: F17Notebook): F17StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  const sup = superpositionSetF17(w);
  const map = mapSetF17(w);
  const charged = new Set(validCharges(w).map((r) => r.target));
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F17.every(ins),
    // Montaje: sensor de fuerza conectado y trabado, sonda conectada y en cero, electrómetro a tierra, papel cableado.
    setupReady: w.force.connected && w.force.secured && w.probeSensor.connected && !!w.evidence.probeZeroed && w.electrometer.grounded && paperWiredF17(w),
    calibrated: !!w.evidence.forceZeroed && !!w.evidence.forceCalibrated && validRulers(w).length >= 1,
    coulomb: charged.has('A') && charged.has('B') && coulombSeriesF17(w).length >= 3,
    superposition: sup.two && sup.three && sup.samePoint,
    map: map.points >= 9 && map.rows >= 2,
    tables: !!nb.charges.q1Id && !!nb.charges.q2Id && nb.coulombRows.filter((r) => r.rId && r.fId && isNum(r.invR2) && isNum(r.fAbs)).length >= 3
      && !!nb.sup.two.fxId && !!nb.sup.three.fxId && isNum(nb.sup.F3) && nb.map.vIds.filter(Boolean).length >= 9,
    calculations: CALC_FIELDS_F17.every((k) => isNum(C[k].value)) && CALC_WITH_U_F17.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.sense && MCQ_KEYS_F17.every((k) => !!nb.mcq[k]),
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF17(nb) >= 3 && answered(nb.closure),
  };
}
