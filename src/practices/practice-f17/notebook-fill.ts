/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F17World } from '../../simulation/f17-world/types';
import { emptyF17Notebook, type F17Notebook } from './notebook';
import { expectedCalcF17, expectedCoulombRowF17, expectedFitF17, expectedSuperF17 } from './expected-results';
import type { RouteIdsF17 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F17World, id: string | undefined) => (id && w.readings[id] ? id : null);
const s12 = Math.sqrt(12);

export function fillNotebookF17(w: F17World, ids: RouteIdsF17, nb: F17Notebook = emptyF17Notebook()): F17Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo depende la fuerza entre dos cargas de su separación, y cómo se suman los campos de varias cargas?',
    prediction: 'Con +10 nC y −20 nC a 10 cm, |F| = ke·|q₁q₂|/r² ≈ 1,80·10⁻⁴ N y atractiva; al duplicar r cae a la cuarta parte. El campo en un punto es la suma vectorial de los campos de cada carga, y en el papel el potencial cambia de forma continua entre los electrodos.',
  };
  const rows: Record<keyof F17Notebook['instruments'], [string, string, string]> = {
    gen: [String(p.gen.resNc), p.uB.chargeNc.toFixed(3), 'hypothetical'],
    force: [String(p.force.res[0] * 1000), p.uB.forceMn.toExponential(2), 'pending'],
    ruler: [String(p.rulerResCm), p.uB.rulerCm.toFixed(3), 'verified'],
    caliper: [String(p.caliperResCm), (p.caliperResCm / s12).toFixed(4), 'verified'],
    probe: [String(p.probe.resN * 1000), p.uB.probeMn.toExponential(2), 'pending'],
    electrometer: [String(p.electrometer.resV), p.uB.potentialV.toFixed(2), 'pending'],
    meter: [String(p.meter.resV), p.uB.voltageV.toFixed(4), 'pending'],
    supply: [String(p.supply.resV), p.uB.supplyV.toFixed(4), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F17Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.setup.radius = calc(p.sphereR.toFixed(3));
  nb.charges = { q1Id: idOr(w, ids.q1), q2Id: idOr(w, ids.q2) };
  nb.coulombRows = nb.coulombRows.map((row, i) => {
    const r = { ...row, rId: idOr(w, ids.rulers[i]), fId: idOr(w, ids.forces[i]) };
    if (!r.rId || !r.fId) return r;
    const e = expectedCoulombRowF17(w, r);
    return { ...r, invR2: fmt(e.invR2, 6), fAbs: fmt(e.fAbs, 6) };
  });
  nb.repeatIds = nb.repeatIds.map((_, i) => idOr(w, ids.repeats[i]));
  nb.sense = expectedFitF17(w, nb).sense;
  nb.sup = {
    ...nb.sup, two: { fxId: idOr(w, ids.two[0]), fyId: idOr(w, ids.two[1]) }, three: { fxId: idOr(w, ids.three[0]), fyId: idOr(w, ids.three[1]) }, qId: idOr(w, ids.qTest),
    vId: idOr(w, ids.potential),
  };
  const su = expectedSuperF17(w, nb);
  nb.sup = { ...nb.sup, F3: fmt(su.F3, 5), fc3x: fmt(su.fc3x, 5), fc3y: fmt(su.fc3y, 5) };
  nb.map = { vIds: nb.map.vIds.map((_, i) => idOr(w, ids.map[i])), sourceId: idOr(w, ids.supply) };
  const c = expectedCalcF17(w, nb);
  nb.calc.slope = calc(fmt(c.slope, 6));
  nb.calc.kExp = calc(fmt(c.kExp, 5), fmt(c.uKExp, 2));
  nb.calc.nExp = calc(fmt(c.nExp, 4));
  nb.calc.F10 = calc(fmt(c.F10, 5), fmt(c.uF10, 2));
  nb.calc.Enet = calc(fmt(c.Enet, 5), fmt(c.uEnet, 2));
  nb.calc.Epaper = calc(fmt(c.Epaper, 4), fmt(c.uEpaper, 2));
  nb.mcq = { mcqArrows: 'field', mcqUnit: 'V', mcqPaper: 'boundaries', mcqNegative: 'inward' };
  nb.contrastText = 'La fuerza medida cayó como 1/r²: el ajuste log-log dio un exponente cercano a 2 y la pendiente de |F| contra 1/r², dividida por |q₁q₂|, coincidió con ke dentro de la incertidumbre. La fuerza fue atractiva con cargas opuestas. La tercera carga cambió la fuerza sobre la carga de prueba según la suma vectorial de componentes. En el papel, el potencial subió de forma monótona del electrodo «−» al «+».';
  nb.analysis = {
    q1: 'La separación de centros fijó la fuerza (1/r²); el signo del producto de las cargas fijó el sentido; la posición de cada fuente fijó su aporte al campo.',
    q2: 'El cero del sensor descargado y la calibración con la pesa patrón fueron lo más sensible: sin ellos toda la serie queda corrida o escalada.',
    q3: 'El mayor residual vino de la inducción entre esferas conductoras a distancias cortas y de la fuga lenta de carga durante la serie.',
    q4: 'La ley de carga puntual deja de valer cuando la separación es comparable al radio de las esferas; el mapa del papel no es el campo del espacio libre porque sus bordes imponen la frontera.',
  };
  nb.closure = 'Fuente apagada y punta levantada antes de desmontar, esferas y fuentes descargadas con la varilla de tierra, pesa patrón guardada; sin incidentes.';
  return nb;
}
