/**
 * Evidencia de F23 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: cambiar la bobina o desconectar no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId`, `instrumentId`, unidad y configuración desde su creación.
 */
import type { F23World } from '../../simulation/f23-world/types';
import { coilAt } from '../../simulation/f23-world/geometry';
import { probeStateF23 } from '../../simulation/f23-world/world';
import { answered, answeredCountF23, isNum, CALC_FIELDS_F23, CALC_WITH_U_F23, COMPARE_KINDS_F23, type F23Notebook } from './notebook';
import { compareSetF23, lenzSetF23, nominalRunsF23, validResistances } from './expected-results';

export interface F23StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  /** Etapa 1: bobina A en el asiento central con su normal hacia +x, imán sin guarda y con clip, signo predicho. */
  orientation: boolean;
  /** Etapa 2: puntas en los bornes correctos, codificador, registrador encendido y en cero, R de la bobina medida. */
  circuit: boolean;
  /** Etapa 3: tres registros nominales con pico y rapidez válidos. */
  motion: boolean;
  /** Etapa 4: bobina B, doble rapidez e imán invertido. */
  comparison: boolean;
  /** Etapa 5: pasada libre con carga (frenado, ∫V²) y abierta. */
  lenz: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F23StageFlags> = ['ppeReady', 'instrumentsInspected', 'orientation', 'circuit', 'motion', 'comparison', 'lenz', 'stationClosed'];

export const INSPECT_REQUIRED_F23 = [
  'rail01', 'encoder01', 'cart01', 'magnet01', 'stand_mid', 'stand_end', 'coilA', 'coilB', 'coilC', 'rack01', 'logger01', 'probes01', 'load01', 'ohm01',
];

export function f23StageEvidence(w: F23World, nb: F23Notebook): F23StageFlags {
  const f = currentEvidenceF23(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF23(w: F23World, nb: F23Notebook): F23StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const mid = coilAt(w, 'mid');
  const pr = probeStateF23(w);
  const cmp = compareSetF23(w);
  const lz = lenzSetF23(w);
  const C = nb.calc;
  const L = nb.lenz;
  const rowOk = (r: { speedId: string | null; maxId: string | null; areaId: string | null; k: string }) => !!r.speedId && !!r.maxId && !!r.areaId && isNum(r.k);
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F23.every(ins),
    orientation: (!!w.evidence['setup:orient'] || (mid === 'coilA' && !w.coils.coilA.reversed && w.seats.mid.screwed && w.magnet.on === 'cart' && !w.magnet.keeper && w.cart.clip)) && !!nb.hypothesis.sign,
    circuit: (!!w.evidence['setup:circuit'] || (pr.state === 'ok' && !!pr.coil && w.coils[pr.coil].at === 'mid' && w.encoder.connected && w.encoder.dir === 1 && w.logger.on && w.logger.zeroed))
      && validResistances(w, 'coilA').length >= 1,
    motion: nominalRunsF23(w).length >= 3,
    comparison: cmp.coilB && cmp.speed && cmp.polarity,
    lenz: lz.load && lz.open,
    tables: !!nb.resist.aId && !!nb.resist.bId && nb.nominal.filter(rowOk).length >= 3 && COMPARE_KINDS_F23.every((k) => rowOk(nb.compare[k]) && isNum(nb.compare[k].measured))
      && !!L.openInId && !!L.openOutId && !!L.loadInId && !!L.loadOutId && !!L.energyId && isNum(L.eEl) && isNum(L.wMag),
    calculations: CALC_FIELDS_F23.every((k) => isNum(C[k].value)) && CALC_WITH_U_F23.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF23(nb) >= 3 && answered(nb.closure),
  };
}
