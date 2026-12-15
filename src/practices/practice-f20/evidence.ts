/**
 * Evidencia de F20 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar la fuente o desarmar un circuito no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F20World } from '../../simulation/f20-world/types';
import { answered, answeredCountF20, isNum, CALC_FIELDS_F20, CALC_WITH_U_F20, NET_IDS_F20, type F20Notebook } from './notebook';
import { boardSetF20, faultSetF20, mixedSetF20, parallelSetF20, seriesSetF20 } from './expected-results';

export interface F20StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  /** Placa sujeta, REL de las puntas hecho y los dos sensores en cero. */
  setupReady: boolean;
  /** Etapa 1: mapa de continuidad de la protoboard. */
  board: boolean;
  /** Etapa 2: serie con dos corrientes y la caída en cada resistor; sensores calibrados. */
  series: boolean;
  /** Etapa 3: paralelo con la corriente total, la de cada rama y la tensión. */
  parallel: boolean;
  /** Etapa 4: red mixta completa (aisladas, R_eq, R3 en circuito, I total, caídas y rama R7–R8). */
  mixed: boolean;
  /** Etapa 5: rama R7–R8 abierta y recuperada. */
  fault: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F20StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'board', 'series', 'parallel', 'mixed', 'fault', 'stationClosed'];

export const INSPECT_REQUIRED_F20 = ['board01', 'tray01', 'sheet01', 'supply01', 'meter01', 'cs1', 'cs2'];

export function f20StageEvidence(w: F20World, nb: F20Notebook): F20StageFlags {
  const f = currentEvidenceF20(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF20(w: F20World, nb: F20Notebook): F20StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const b = boardSetF20(w);
  const m = mixedSetF20(w);
  const fl = faultSetF20(w);
  const C = nb.calc;
  const s = nb.series;
  const p = nb.parallel;
  const x = nb.mixed;
  const fa = nb.fault;
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F20.every(ins),
    setupReady: w.board.secured && !!w.evidence.meterRel && !!w.evidence['zero:cs1'] && !!w.evidence['zero:cs2'],
    board: b.strip && b.gap && b.rail,
    series: seriesSetF20(w).length >= 1 && !!w.evidence['cal:cs1'] && !!w.evidence['cal:cs2'],
    parallel: parallelSetF20(w).length >= 1,
    mixed: m.isolated && m.req && m.r3In && m.total && m.drops && m.branch,
    fault: fl.open && fl.recovered,
    tables: !!nb.board.stripId && !!nb.board.gapId && !!nb.board.railId && !!nb.board.rails
      && !!s.raId && !!s.rbId && !!s.iId && !!s.v1Id && !!s.v2Id && !!s.vsId && isNum(s.req) && isNum(s.iPred) && isNum(s.sumV)
      && !!p.iTotId && !!p.i1Id && !!p.i2Id && !!p.vId && isNum(p.req) && isNum(p.sumI)
      && NET_IDS_F20.every((k) => !!x.rIds[k]) && !!x.reqId && !!x.iTotId && !!x.vsId && !!x.i78Id && isNum(x.reqPred) && isNum(x.iPred) && isNum(x.kcl) && isNum(x.kvl)
      && !!fa.iTotId && !!fa.iTotRecId,
    calculations: CALC_FIELDS_F20.every((k) => isNum(C[k].value)) && CALC_WITH_U_F20.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF20(nb) >= 3 && answered(nb.closure),
  };
}
