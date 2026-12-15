/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F20World } from '../../simulation/f20-world/types';
import { emptyF20Notebook, NET_IDS_F20, type F20Notebook } from './notebook';
import { expectedCalcF20, expectedFaultF20, expectedMixedF20, expectedParallelF20, expectedSeriesF20 } from './expected-results';
import type { RouteIdsF20 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F20World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF20(w: F20World, ids: RouteIdsF20, nb: F20Notebook = emptyF20Notebook()): F20Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo se reparten la corriente y la tensión en resistores en serie, en paralelo y en una red mixta, y se cumplen las leyes de Kirchhoff en cada nodo y cada malla?',
    prediction: 'En serie R_eq = 300 Ω y pasan 16,7 mA con 5 V (1,67 V y 3,33 V); en paralelo R_eq = 66,7 Ω y pasan 75 mA, 50 mA por 100 Ω y 25 mA por 200 Ω. La red mixta de ocho resistores tiene R_eq ≈ 1043 Ω y con 10 V pasan ≈ 9,6 mA. En cada nodo ΣI = 0 y en cada malla ΣV = 0.',
  };
  const m = p.meter;
  const rows: Record<keyof F20Notebook['instruments'], [string, string, string]> = {
    meterV: [String(m.vRes[1]), (m.vRes[1] / Math.sqrt(12)).toFixed(4), 'verified'],
    meterA: [String(m.aRes[1] * 1000), (m.aRes[1] * 1000 / Math.sqrt(12)).toFixed(4), 'verified'],
    meterOhm: [String(m.ohmRes[1]), (m.ohmRes[1] / Math.sqrt(12)).toFixed(3), 'verified'],
    sensor: [String(p.sensor.resA * 1000), (p.sensor.resA * 1000 / Math.sqrt(12)).toFixed(4), 'pending'],
    supply: [String(p.supply.meterVRes), (p.supply.meterVFull * 0.025 / Math.sqrt(3)).toFixed(3), 'pending'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F20Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.board = {
    stripId: idOr(w, ids.strip), gapId: idOr(w, ids.gap), railId: idOr(w, ids.rail),
    rails: w.board.splitRails ? 'split' : 'continuous',
  };
  nb.series = { ...nb.series, raId: idOr(w, ids.ra), rbId: idOr(w, ids.rb), iId: idOr(w, ids.sI1), i2Id: idOr(w, ids.sI2), v1Id: idOr(w, ids.sV1), v2Id: idOr(w, ids.sV2), vsId: idOr(w, ids.sVs) };
  const s = expectedSeriesF20(w, nb.series);
  nb.series = { ...nb.series, req: fmt(s.req, 5), iPred: fmt(s.iPred, 5), sumV: fmt(s.sumV, 5), p: fmt(s.p, 4) };
  nb.parallel = { ...nb.parallel, iTotId: idOr(w, ids.pIt), i1Id: idOr(w, ids.pI1), i2Id: idOr(w, ids.pI2), vId: idOr(w, ids.pV) };
  const pa = expectedParallelF20(w, nb, nb.parallel);
  nb.parallel = { ...nb.parallel, req: fmt(pa.req, 5), sumI: fmt(pa.sumI, 5), i1Pred: fmt(pa.i1Pred, 5), i2Pred: fmt(pa.i2Pred, 5) };
  nb.mixed = {
    ...nb.mixed,
    rIds: Object.fromEntries(NET_IDS_F20.map((k) => [k, idOr(w, ids.r[k])])) as F20Notebook['mixed']['rIds'],
    reqId: idOr(w, ids.mReq), r3InId: idOr(w, ids.mR3In), iTotId: idOr(w, ids.mIt), vsId: idOr(w, ids.mVs), v1Id: idOr(w, ids.mV1), v234Id: idOr(w, ids.mV234),
    v5Id: idOr(w, ids.mV5), v678Id: idOr(w, ids.mV678), i78Id: idOr(w, ids.mI78),
  };
  const mx = expectedMixedF20(w, nb.mixed);
  nb.mixed = { ...nb.mixed, reqPred: fmt(mx.reqPred, 6), iPred: fmt(mx.iPred, 5), kcl: fmt(mx.kcl, 3), kvl: fmt(mx.kvl, 3) };
  nb.fault = { ...nb.fault, iTotId: idOr(w, ids.fIt), i78Id: idOr(w, ids.fI78), v678Id: idOr(w, ids.fV678), iTotRecId: idOr(w, ids.fItRec), i78RecId: idOr(w, ids.fI78Rec) };
  const fa = expectedFaultF20(w, nb, nb.fault);
  nb.fault = { ...nb.fault, reqOpen: fmt(fa.reqOpen, 6) };
  const c = expectedCalcF20(w, nb);
  nb.calc.reqSeries = calc(fmt(c.reqSeries, 5), fmt(c.uReqSeries, 2));
  nb.calc.reqParallel = calc(fmt(c.reqParallel, 5), fmt(c.uReqParallel, 2));
  nb.calc.reqMixed = calc(fmt(c.reqMixed, 6), fmt(c.uReqMixed, 2));
  nb.calc.iMixed = calc(fmt(c.iMixed, 5), fmt(c.uIMixed, 2));
  nb.calc.kcl = calc(fmt(c.kcl, 3));
  nb.calc.kvl = calc(fmt(c.kvl, 3));
  nb.calc.pSupplied = calc(fmt(c.pSupplied, 4));
  nb.calc.pAbsorbed = calc(fmt(c.pAbsorbed, 4));
  nb.mcq1 = 'series';
  nb.mcq2 = 'parallelPaths';
  nb.contrastText = 'La R_eq de la serie fue la suma y la del paralelo la inversa de la suma de inversas, dentro de la incertidumbre de los resistores medidos aislados. La corriente en serie fue la misma en los dos sensores y en paralelo la total fue la suma de las ramas. En la red mixta, la R_eq predicha con las ocho resistencias aisladas coincidió con la medida en los bornes con la fuente retirada, y los residuos de Kirchhoff quedaron en el orden de la resolución.';
  nb.analysis = {
    q1: 'La topología fijó el reparto: en serie la misma corriente y tensiones proporcionales a R; en paralelo la misma tensión y corrientes inversas a R; la red mixta se reduce por partes.',
    q2: 'La calibración de los sensores contra el multímetro en serie fue lo más sensible: sin ella todas las corrientes quedan multiplicadas por su factor de escala.',
    q3: 'El mayor residuo vino de la tolerancia de los resistores (que se elimina usando los valores medidos) y de las caídas en los derivadores y contactos, de algunos miliohmios.',
    q4: 'El modelo lineal deja de valer con el bombillo (su resistencia sube con la temperatura) o con un resistor sobre su potencia nominal; el óhmetro no vale con la fuente conectada.',
  };
  nb.closure = 'Fuente apagada antes de cada cambio y al final, bornes retirados, puntas enfundadas, multímetro apagado y componentes fríos de vuelta en la bandeja; sin incidentes.';
  return nb;
}
