/**
 * Evidencia de F25 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar la fuente o desarmar el circuito no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F25World } from '../../simulation/f25-world/types';
import { answered, answeredCountF25, isNum, CALC_FIELDS_F25, CALC_WITH_U_F25, type F25Notebook } from './notebook';
import { capCheckedF25, chargeRunsF25, dischargeConfigsF25, ohmedPartsF25, plateSetF25 } from './expected-results';

export interface F25StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  /** Etapa 1: los dos resistores medidos con el óhmetro y el capacitor comprobado descargado. */
  components: boolean;
  /** Etapa 2: circuito RC armado (resistor en serie, capacitor con la polaridad correcta, sin rama en paralelo) con CH2 en v_C. */
  built: boolean;
  /** Etapa 3: una carga registrada con cuatro cursores y el cruce de τ. */
  charged: boolean;
  /** Etapa 4: descargas en dos configuraciones R·C. */
  discharged: boolean;
  /** Etapa 5: placas con aire y con lámina a V fija, una a Q fija y la separación leída. */
  dielectric: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F25StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'components', 'built', 'charged', 'discharged', 'dielectric', 'stationClosed'];

export const INSPECT_REQUIRED_F25 = [
  'supply01', 'scope01', 'board01', 'switch01', 'r56k', 'r100k', 'r1k', 'jumper01', 'c10u', 'c100n', 'dmm01', 'probes01', 'ch1p', 'ch2p', 'gnd01',
  'plates01', 'slab01', 'battery01', 'elec01', 'cref01', 'feeler01',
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
  const ps = plateSetF25(w);
  const rs = w.slots.rs;
  const cap = w.slots.c;
  const ohmed = ohmedPartsF25(w);
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F25.every(ins),
    // Preparación: masa del osciloscopio en GND, electrómetro en cero y calibrado, vernier en cero con la galga, galga y patrón retirados.
    setupReady: w.scope.ground === 'GND' && w.elec.connected && w.elec.zeroed && w.elec.calibrated && w.plates.zeroed && !w.plates.feeler && !w.elec.refOn,
    components: ohmed.includes('r56k') && ohmed.includes('r100k') && capCheckedF25(w),
    built: !!rs && rs !== 'jumper01' && !!cap && !w.caps[cap].damaged && !(w.capReversed && w.caps[cap].polarized) && !w.slots.rp && w.scope.ch2.tip === 'N2' && w.scope.ground === 'GND',
    charged: chargeRunsF25(w).length >= 1,
    discharged: dischargeConfigsF25(w).length >= 2,
    dielectric: ps.gap && ps.airV && ps.slabV && ps.isolated,
    tables: nb.comp.r1Id !== null && nb.comp.r2Id !== null && nb.charge.pIds.filter(Boolean).length >= 4 && !!nb.charge.crossId && isNum(nb.charge.tau)
      && nb.dischargeRows.filter((r) => r.crossId && isNum(r.tau)).length >= 2 && nb.plateRows.filter((r) => r.qId && r.vId && isNum(r.C)).length >= 3,
    calculations: CALC_FIELDS_F25.every((k) => isNum(C[k].value)) && CALC_WITH_U_F25.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2 && !!nb.mcq3,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF25(nb) >= 3 && answered(nb.closure),
  };
}
