/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F16World } from '../../simulation/f16-world/types';
import { emptyF16Notebook, type F16Notebook } from './notebook';
import { expectedCalcF16, expectedCalibF16, expectedCondF16, expectedMixF16 } from './expected-results';
import type { RouteIdsF16 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F16World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF16(w: F16World, ids: RouteIdsF16, nb: F16Notebook = emptyF16Notebook()): F16Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cuánto calor necesita cada metal para cambiar su temperatura y con qué rapidez lo conduce una barra?',
    prediction: 'El agua (c = 4186 J/(kg·K)) cambia poco su temperatura al recibir el calor de un bloque de 100 g: con aluminio a 80 °C y 200 g de agua a 22 °C, T_eq ≈ 27 °C; con cobre, menos de la mitad del aumento. El cobre conduce casi el doble que el aluminio, así que el calor llega antes a cada termopar.',
  };
  const rows: Record<keyof F16Notebook['instruments'], [string, string, string]> = {
    balance: [String(p.balance.resG), p.uB.massG.toFixed(4), 'verified'],
    cylinder: [String(p.cyl.resMl), p.uB.volMl.toFixed(3), 'verified'],
    thermo: [String(p.thermo.resC), p.uB.thermoC.toFixed(3), 'verified'],
    probe: [String(p.probe.low[2]), p.uB.probeC.toFixed(3), 'verified'],
    tc: [String(p.tc.resC), p.uB.tcC.toFixed(3), 'verified'],
    logger: ['1', (1 / Math.sqrt(12)).toFixed(3), 'verified'],
    ruler: [String(p.rulerResCm), p.uB.rulerCm.toFixed(3), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F16Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.setup.cWater = calc(String(p.cWater));
  nb.setup.cCup = calc(String(p.cup.c));
  nb.setup.area = calc((Math.PI * p.bar.r ** 2).toExponential(4));
  nb.calib = { ...nb.calib, iceId: idOr(w, ids.ice), refId: idOr(w, ids.ref), probeRefId: idOr(w, ids.probeRef), cupId: idOr(w, ids.cup) };
  nb.calib.Ccal = fmt(expectedCalibF16(w, nb).C, 4);
  const metals = ['al', 'cu'];
  nb.mixRows = nb.mixRows.map((row, i) => {
    const r = { ...row, metal: metals[i], mmId: idOr(w, ids.mm[i]), mwId: idOr(w, ids.mw[i]), tw0Id: idOr(w, ids.tw0[i]), tm0Id: idOr(w, ids.tm0[i]), teqId: idOr(w, ids.teq[i]) };
    const e = expectedMixF16(w, nb, r);
    return { ...r, dTw: fmt(e.dTw, 4), dTm: fmt(e.dTm, 4), c: fmt(e.c, 4), teqPred: fmt(e.teqPred, 4) };
  });
  const bars = ['barAl', 'barCu'];
  nb.condRows = nb.condRows.map((row, i) => {
    const r = { ...row, bar: bars[i], x1Id: idOr(w, ids.x[i]?.[0]), x2Id: idOr(w, ids.x[i]?.[2]), t1Id: idOr(w, ids.tEnd[i]?.[0]), t2Id: idOr(w, ids.tEnd[i]?.[2]), dId: idOr(w, ids.d[i]?.[2]) };
    const e = expectedCondF16(w, nb, r);
    return { ...r, dx: fmt(e.dx, 4), grad: fmt(e.grad, 4), q: fmt(e.q, 4) };
  });
  const c = expectedCalcF16(w, nb);
  nb.calc.Ccal = calc(fmt(c.Ccal, 4), fmt(c.uCcal, 2));
  nb.calc.cAl = calc(fmt(c.cAl, 4), fmt(c.uAl, 2));
  nb.calc.cCu = calc(fmt(c.cCu, 4), fmt(c.uCu, 2));
  nb.calc.qLoss = calc(fmt(c.qLoss, 3));
  nb.calc.qAl = calc(fmt(c.qAl, 4));
  nb.calc.qCu = calc(fmt(c.qCu, 4));
  nb.calc.delayRatio = calc(fmt(c.delayRatio, 3));
  nb.mcq1 = 'hotToCold';
  nb.mcq2 = 'losses';
  nb.mcq3 = 'environment';
  nb.contrastText = 'Los calores específicos medidos del aluminio y del cobre coincidieron con los de la tabla dentro de la incertidumbre al incluir la capacidad del vaso. El calor que cedió el metal fue algo mayor que el que ganaron el agua y el vaso: la diferencia se fue al ambiente por la tapa y la camisa. En las barras, la temperatura bajó con la distancia a la fuente y el calor llegó antes al último termopar en el cobre que en el aluminio.';
  nb.analysis = {
    q1: 'La capacidad calorífica del agua fijó cuánto subió su temperatura; la del metal (m·c) fijó cuánto calor llevó cada bloque.',
    q2: 'La calibración de las sondas en el hielo y con el termómetro de referencia fue la más sensible: un error de 0,5 °C en el cero cambia ΔT del agua cerca de un 10 %.',
    q3: 'El mayor residual vino de las pérdidas por la tapa durante el traspaso y de la temperatura del metal al salir del baño (se enfría unos segundos en el aire).',
    q4: 'El modelo de mezcla supone un sistema aislado y sin cambio de fase; la ley de Fourier con gradiente lineal vale cerca del estado estacionario, no al inicio del registro.',
  };
  nb.closure = 'Plancha y fuente apagadas antes de desmontar, bloques calientes manipulados solo con la pinza, sondas al soporte, registro cortado y agua al desecho; sin incidentes.';
  return nb;
}
