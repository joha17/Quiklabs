/**
 * Evidencia de F22 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar la fuente o cambiar la placa no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F22World } from '../../simulation/f22-world/types';
import { contactF22, wireDzF22 } from '../../simulation/f22-world/world';
import { plateInGap } from '../../simulation/f22-world/geometry';
import { answered, answeredCountF22, isNum, CALC_FIELDS_F22, CALC_WITH_U_F22, type F22Notebook } from './notebook';
import { angleSetF22, currentSetF22, fieldSetF22, lengthSetF22, torqueSetF22, validFields, validRulers } from './expected-results';

export interface F22StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  /** Etapa 1: B del entrehierro medido con la sonda y largo de la placa con la regla. */
  calibrated: boolean;
  /** Etapa 2: F contra I con cuatro corrientes y una invertida. */
  current: boolean;
  /** Etapa 3: F contra L con tres placas. */
  length: boolean;
  /** Etapa 4: F contra B con tres campos medidos. */
  field: boolean;
  /** Etapa 5: varilla a cuatro ángulos. */
  angle: boolean;
  /** Etapa 6: espira a tres ángulos. */
  torque: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F22StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'calibrated', 'current', 'length', 'field', 'angle', 'torque', 'stationClosed'];

export const INSPECT_REQUIRED_F22 = [
  'source01', 'ammeter01', 'leads01', 'balance01', 'magnets01', 'stand01', 'plate01', 'rack01', 'magbox01', 'ruler01', 'tesla01', 'probe01', 'thermo01', 'em01', 'fieldctl01',
  'stage01', 'fsensor01', 'rod01', 'loop01', 'mountrack01',
];

export function f22StageEvidence(w: F22World, nb: F22Notebook): F22StageFlags {
  const f = currentEvidenceF22(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

/** Montaje listo: circuito a la placa con conectores firmes, amperímetro en 10 A, placa trabada en la región uniforme sin rozar, sonda y sensor en cero, balanza tarada, goniómetro trabado. */
export function setupReadyF22(w: F22World): boolean {
  const L = w.leads;
  const s = w.stand;
  const b = w.balance;
  return L.red.to === 'ammeter' && L.black.to === 'holder' && L.blue.to === 'holder' && L.red.tight && L.black.tight && L.blue.tight && w.ammeter.rangeIdx === 1
    && !!s.plate && s.clamped && plateInGap(w) && Math.abs(wireDzF22(w)) <= w.params.uniformCm && contactF22(w) === 0
    && w.probe.connected && w.probe.zeroed && !w.probe.zeroInField && !w.probe.flipped && w.fsensor.connected && !!w.evidence.sensorZeroed
    && b.tared && !b.taredLive && Math.abs(b.tarePan - (w.params.magnets.yokeG + w.magnets.n * w.params.magnets.pairG)) < 1e-6 && w.stage.locked;
}

function currentEvidenceF22(w: F22World, nb: F22Notebook): F22StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  const cs = currentSetF22(w);
  const rowsF = <T extends { F: string }>(rows: T[], ok: (r: T) => boolean) => rows.filter((r) => ok(r) && isNum(r.F)).length;
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F22.every(ins),
    setupReady: setupReadyF22(w),
    calibrated: validFields(w).some((r) => r.target === 'gap' && Math.abs(r.value) > 0.01) && validRulers(w).length >= 1,
    current: cs.n >= 4 && cs.reversed,
    length: lengthSetF22(w) >= 3,
    field: fieldSetF22(w) >= 3,
    angle: angleSetF22(w) >= 4,
    torque: torqueSetF22(w) >= 3,
    tables: !!nb.calib.bId && !!nb.calib.lId && rowsF(nb.currentRows, (r) => !!r.iId && !!r.mId) >= 4 && rowsF(nb.lengthRows, (r) => !!r.lId && !!r.mId) >= 3
      && rowsF(nb.fieldRows, (r) => !!r.bId && !!r.mId) >= 3 && nb.angleRows.filter((r) => r.aId && r.fId && isNum(r.Fpred)).length >= 4
      && nb.torqueRows.filter((r) => r.aId && r.tId && isNum(r.tPred)).length >= 3,
    calculations: CALC_FIELDS_F22.every((k) => isNum(C[k].value)) && CALC_WITH_U_F22.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF22(nb) >= 3 && answered(nb.closure),
  };
}
