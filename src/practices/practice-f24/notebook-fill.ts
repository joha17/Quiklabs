/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F24World } from '../../simulation/f24-world/types';
import { emptyF24Notebook, type F24Notebook } from './notebook';
import { expectedCalcF24, expectedCompareF24, expectedEnergyF24, expectedLoadF24, expectedSpeedF24 } from './expected-results';
import type { RouteIdsF24 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F24World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF24(w: F24World, ids: RouteIdsF24, nb: F24Notebook = emptyF24Notebook()): F24Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo depende la fem de un generador de espira giratoria de la rapidez de giro, del número de vueltas y del campo, y qué le cuesta a la mano entregar energía a una carga?',
    prediction: 'La fem es sinusoidal con pico N·B·A·ω: con N = 100, B = 0,10 T y A = 0,002 m² a 5 Hz el pico es 0,628 V y V_rms = 0,444 V. Al duplicar ω, N o B se duplica el pico. Con carga circula corriente y aparece un par que se opone al giro: la mano hace más par y la eficiencia queda por debajo de 1 por el cobre y el rozamiento.',
  };
  const rows: Record<keyof F24Notebook['instruments'], [string, string, string]> = {
    voltmeter: [String(p.voltmeter.ranges[1] * p.voltmeter.resRel), ((p.voltmeter.ranges[1] * p.voltmeter.resRel) / Math.sqrt(12)).toFixed(5), 'verified'],
    scope: [(p.scope.vRanges[1] / 2048).toPrecision(2), (p.scope.vRanges[1] / 2048 / Math.sqrt(12)).toPrecision(2), 'verified'],
    tacho: [String(p.tacho.resRpm), String(p.uB.rpm), 'verified'],
    torque: [String(p.scope.tauRes), String(p.uB.torque), 'pending'],
    probe: [String(p.scope.iRes), (p.scope.iRes / Math.sqrt(12)).toPrecision(2), 'pending'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F24Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  // Montaje: lo rotulado en la placa y en el selector de carga.
  nb.setup.n = calc('100');
  nb.setup.area = calc(String(p.areaM2));
  nb.setup.b = calc(String(p.bNarrow));
  nb.setup.rc = calc(String(Math.round(100 * p.rPerTurn * 1000) / 1000));
  nb.setup.rl = calc(String(p.loads[3]));
  nb.speedRows = nb.speedRows.map((row, i) => {
    const r = { ...row, tachId: idOr(w, ids.tach[i]), freqId: idOr(w, ids.freq[i]), peakId: idOr(w, ids.peak[i]), rmsId: idOr(w, ids.rms[i]) };
    const e = expectedSpeedF24(w, nb, r);
    return { ...r, omega: fmt(e.omega, 5), omegaUnit: 'rad/s', epsPred: fmt(e.epsPred, 4), ratio: fmt(e.ratio, 4) };
  });
  const cmp = (tach: string, peak: string, n: number, b: number) => {
    const r = { tachId: idOr(w, tach), peakId: idOr(w, peak), n: String(n), b: String(b), epsPred: '' };
    return { ...r, epsPred: fmt(expectedCompareF24(w, nb, r).epsPred, 4) };
  };
  nb.nRow = cmp(ids.nTach, ids.nPeak, 200, p.bNarrow);
  nb.bRow = cmp(ids.bTach, ids.bPeak, 100, p.bWide);
  const L = { ...nb.loadRow, tachId: idOr(w, ids.loadTach), peakOpenId: idOr(w, ids.peak[1]), peakLoadId: idOr(w, ids.peakLoad), tauOpenId: idOr(w, ids.tauOpen[1]), tauLoadId: idOr(w, ids.tauLoad) };
  const el = expectedLoadF24(w, nb, L);
  nb.loadRow = { ...L, vPred: fmt(el.vPred, 4), dTau: fmt(el.dTau, 3) };
  const E = { ...nb.energyRow, pinId: idOr(w, ids.pin), poutId: idOr(w, ids.pout), irmsId: idOr(w, ids.iLoad), tachId: idOr(w, ids.loadTach) };
  const ee = expectedEnergyF24(w, nb, E);
  nb.energyRow = { ...E, pcu: fmt(ee.pcu, 3), pfric: fmt(ee.pfric, 3), eta: fmt(ee.eta, 3) };
  const C = expectedCalcF24(w, nb);
  nb.calc = {
    k: calc(fmt(C.k, 4), fmt(C.uK, 2)),
    slope: calc(fmt(C.slope, 4), fmt(Math.max(C.uSlope, 1e-5), 2)),
    ratio: calc(fmt(C.ratio, 4)),
    eta: calc(fmt(C.eta, 3), fmt(C.uEta, 2)),
    pfric: calc(fmt(C.pfric, 3)),
  };
  nb.mcq1 = 'zero';
  nb.mcq2 = 'more';
  nb.contrastText = `La pendiente de V_pico frente a ω (${fmt(C.slope, 4)} V·s/rad) coincide con N·B·A = ${fmt(C.k, 4)} V·s/rad dentro de la incertidumbre: la fem es proporcional a ω. Con 200 vueltas el pico se duplicó y con el entrehierro ancho bajó en la proporción del campo. Con la carga de 10 Ω la tensión en bornes cayó por la resistencia interna y el par de la mano aumentó: la potencia eléctrica sale del eje. η = ${fmt(C.eta, 3)} porque casi toda la potencia de entrada se va en rozamiento de rodamientos y escobillas.`;
  nb.analysis = {
    q1: 'La fem depende de la rapidez con que cambia el flujo: dΦ/dt = N·B·A·ω·sin ωt; con el rotor quieto no hay variación de flujo y la fem es cero aunque el campo exista.',
    q2: 'V_rms = V_pico/√2 solo para una sinusoide pura; el voltímetro de verdadero valor eficaz y el ajuste del analizador lo confirman (cociente ≈ 0,707).',
    q3: 'La corriente en la espira dentro del campo produce un par que se opone al giro (ley de Lenz); por eso la mano debe hacer más par con la carga cerrada a la misma rapidez.',
    q4: 'Las pérdidas son el calor en el cobre (I²R) de la bobina y las escobillas y el rozamiento de rodamientos y escobillas; este último domina a baja potencia.',
    q5: 'La frecuencia eléctrica es la del rotor (una espira, dos polos): con el engranaje 5:1, una vuelta por segundo de manivela da 5 Hz.',
  };
  nb.closure = 'Rotor detenido por rozamiento sin frenarlo a mano, pasador puesto, carga abierta, instrumentos apagados, cárter cerrado y puesto cerrado.';
  return nb;
}
