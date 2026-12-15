/**
 * Evidencia de F19 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar la fuente o desarmar el circuito no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F19World } from '../../simulation/f19-world/types';
import { answered, answeredCountF19, isNum, CALC_FIELDS_F19, CALC_WITH_U_F19, type F19Notebook } from './notebook';
import { continuityF19, hotResistorTempsF19, offCircuitRF19, pointsByCompF19, validPairsF19 } from './expected-results';

export interface F19StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  /** Etapa 1: examinar conexiones (continuidad de una tira y de un bus, R de dos componentes fuera del circuito). */
  examined: boolean;
  /** Etapa 2: circuito construido con un par V–I válido (amperímetro en serie, voltímetro en paralelo). */
  built: boolean;
  /** Etapa 3: curva de un resistor (≥ 5 puntos) y su temperatura con la fuente entregando potencia. */
  curve: boolean;
  /** Etapa 4: segundo resistor (≥ 5 puntos) y lámpara (≥ 5 puntos). */
  compare: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F19StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'examined', 'built', 'curve', 'compare', 'stationClosed'];

export const INSPECT_REQUIRED_F19 = ['board01', 'ps01', 'tray01', 'r10', 'r50', 'r100', 'lamp', 'mm1', 'mm2', 'ref01', 'thermo01', 'leads', 'jumpers'];

export function f19StageEvidence(w: F19World, nb: F19Notebook): F19StageFlags {
  const f = currentEvidenceF19(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

/** Primer resistor con al menos cinco puntos válidos y los componentes con cinco puntos. */
export function curveCompsF19(w: F19World) {
  const pts = pointsByCompF19(w);
  const resistors = (['r10', 'r50', 'r100'] as const).filter((c) => pts[c] >= 5);
  return { resistors, lamp: pts.lamp >= 5 };
}

function currentEvidenceF19(w: F19World, nb: F19Notebook): F19StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  const cont = continuityF19(w);
  const off = offCircuitRF19(w);
  const cc = curveCompsF19(w);
  const rowsOk = (rows: Array<{ vId: string | null; iId: string | null }>) => rows.filter((r) => r.vId && r.iId).length;
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F19.every(ins),
    // Montaje: protoboard trabada y los dos multímetros calibrados con el patrón.
    setupReady: w.board.secured && !!w.evidence['cal:m1'] && !!w.evidence['cal:m2'],
    examined: cont.strip && cont.bus && Object.values(off).filter((x) => x.length > 0).length >= 2,
    built: validPairsF19(w).length >= 1,
    curve: cc.resistors.length >= 1 && hotResistorTempsF19(w).length >= 1,
    compare: cc.resistors.length >= 2 && cc.lamp,
    tables: !!nb.examine.contId && !!nb.examine.busId && Object.values(nb.examine.r0).filter(Boolean).length >= 2 && !!nb.curve.comp && rowsOk(nb.curve.rows) >= 5
      && nb.curve.rows.filter((r) => isNum(r.p)).length >= 5 && !!nb.second.comp && rowsOk(nb.second.rows) >= 5 && rowsOk(nb.lamp) >= 5 && nb.lamp.filter((r) => isNum(r.r)).length >= 5
      && !!nb.tempId,
    calculations: CALC_FIELDS_F19.every((k) => isNum(C[k].value)) && CALC_WITH_U_F19.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF19(nb) >= 3 && answered(nb.closure),
  };
}
