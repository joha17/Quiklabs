/**
 * Evidencia de F13 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: descolgar la masa o acortar el hilo no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F13World } from '../../simulation/f13-world/types';
import { answered, answeredCountF13, isNum, type DynRow, type F13Notebook, type PendRow, type StaticRow } from './notebook';
import { crestPairs, dynLoads, eqLoads, massOf, pendulumCells, vaneCrests } from './expected-results';

export interface F13StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  equilibrium: boolean;
  smallOscillation: boolean;
  masses: boolean;
  pendulum: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F13StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'equilibrium', 'smallOscillation', 'masses', 'pendulum', 'stationClosed'];

export const INSPECT_REQUIRED_F13 = [
  'stand01', 'spring01', 'hanger01', 'rack01', 'vane01', 'jack01', 'sensor01', 'guard01', 'ref01', 'logger01', 'balance01', 'pstand01', 'pivot01', 'bob01', 'protractor01',
  'scale01', 'gate01',
];

export function f13StageEvidence(w: F13World, nb: F13Notebook): F13StageFlags {
  const f = currentEvidenceF13(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

const sOk = (r: StaticRow) => !!r.eqId && isNum(r.m);
const dOk = (r: DynRow) => !!r.aId && !!r.bId && isNum(r.m) && isNum(r.N) && isNum(r.T);
const pOk = (r: PendRow) => !!r.topId && !!r.botId && !!r.angleId && !!r.periodId && isNum(r.L) && isNum(r.Tpred);

function currentEvidenceF13(w: F13World, nb: F13Notebook): F13StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const s = w.sensor;
  const C = nb.calc;
  const o = nb.osc;
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F13.every(ins),
    // Montaje: resorte colgado con pestillo, protección en anillo, detector conectado con cero y escala sobre la placa.
    setupReady: w.spring.onHook && w.spring.latched && s.guard === 'ring' && s.connected && s.zeroed && s.calibrated,
    // Etapa 1: masas pesadas y equilibrio leído en reposo con al menos dos cargas.
    equilibrium: !!massOf(w, 'hanger') && !!massOf(w, 'disks') && eqLoads(w).size >= 2,
    // Etapa 2: un registro de una oscilación pequeña soltada sin empujón, con dos crestas separadas.
    smallOscillation: crestPairs(w, { vane: false }).length >= 1,
    // Etapa 3: tres masas distintas y el registro amortiguado con la aleta.
    masses: dynLoads(w).size >= 3 && vaneCrests(w).length >= 2,
    // Etapa 4: dos longitudes, cada una a ángulo pequeño y grande.
    pendulum: pendulumCells(w).size >= 4,
    tables: nb.staticRows.filter(sOk).length >= 3 && nb.dynRows.filter(dOk).length >= 3 && nb.pendRows.filter(pOk).length >= 4 && !!o.eqId && !!o.c1Id && !!o.c2Id && isNum(o.A),
    calculations: isNum(C.kStatic.value) && isNum(C.kDyn.value) && isNum(C.kDyn.uncertainty) && isNum(C.g.value) && isNum(C.g.uncertainty) && isNum(C.f100.value) && isNum(C.ratio.value),
    contrast: answered(nb.contrastText) && !!nb.mcq,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF13(nb) >= 3 && answered(nb.closure),
  };
}
