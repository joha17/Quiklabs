/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F23World } from '../../simulation/f23-world/types';
import { COMPARE_KINDS_F23, emptyF23Notebook, type F23Notebook, type TrialRow } from './notebook';
import { expectedCalcF23, expectedCompareF23, expectedLenzF23, expectedTrialF23 } from './expected-results';
import type { RouteIdsF23 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F23World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF23(w: F23World, ids: RouteIdsF23, nb: F23Notebook = emptyF23Notebook()): F23Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo depende la fem inducida en una bobina de la rapidez del imán, del número de vueltas y de la orientación de sus polos?',
    prediction: 'Con el norte hacia la bobina y la normal hacia +x, el flujo crece al acercarse y la fem del primer lóbulo es negativa (ε = −dΛ/dt); al salir cambia de signo. El pico crece con la rapidez y con N; el área de cada lóbulo vale Λ máx y no depende de la rapidez.',
    sign: 'negative',
  };
  const s12 = Math.sqrt(12);
  const rows: Record<keyof F23Notebook['instruments'], [string, string, string]> = {
    volt: [(4 / 2 ** p.volt.bits).toExponential(2), (4 / 2 ** p.volt.bits / s12).toExponential(2), 'hypothetical'],
    logger: [String(1 / 1000), (1 / 1000 / s12).toExponential(2), 'hypothetical'],
    encoder: [String(p.encoder.resCm), (p.encoder.resCm / s12).toFixed(4), 'verified'],
    ohm: [String(p.ohm.resOhm), (p.ohm.resOhm / s12).toFixed(5), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F23Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  const massG = (p.cart.massKg + p.magnet.massKg) * 1000;
  nb.setup.mass = { value: massG.toFixed(1), uncertainty: '0.1', readingId: null, unit: 'g' };
  nb.setup.NA = { value: String(p.coils.coilA.N), uncertainty: '', readingId: null, unit: '' };
  nb.setup.NB = { value: String(p.coils.coilB.N), uncertainty: '', readingId: null, unit: '' };
  nb.resist = { aId: idOr(w, ids.rA), bId: idOr(w, ids.rB) };
  const trial = (t: { speed: string; max: string; min: string; area: string } | undefined): TrialRow => {
    const r: TrialRow = { speedId: idOr(w, t?.speed), maxId: idOr(w, t?.max), minId: idOr(w, t?.min), areaId: idOr(w, t?.area), k: '' };
    return { ...r, k: fmt(expectedTrialF23(w, r).k, 5) };
  };
  nb.nominal = nb.nominal.map((_, i) => trial(ids.nominal[i]));
  for (const kind of COMPARE_KINDS_F23) {
    const row = { ...trial(ids.compare[kind]), expected: '', measured: '' };
    const c = expectedCompareF23(w, nb, kind, row);
    nb.compare[kind] = { ...row, expected: fmt(c.expected, 4), measured: fmt(c.measured, 4) };
  }
  const I = ids.lenz;
  nb.lenz = { ...nb.lenz, openInId: idOr(w, I.openIn), openOutId: idOr(w, I.openOut), loadInId: idOr(w, I.loadIn), loadOutId: idOr(w, I.loadOut), energyId: idOr(w, I.energy) };
  const lz = expectedLenzF23(w, nb);
  nb.lenz = { ...nb.lenz, iOpen: '0', iLoad: fmt(lz.iLoad, 4), dKopen: fmt(lz.dKopen, 4), dKload: fmt(lz.dKload, 4), wMag: fmt(lz.wMag, 4), eEl: fmt(lz.eEl, 4) };
  const c = expectedCalcF23(w, nb);
  nb.calc.k = calc(fmt(c.k, 5), fmt(c.uK, 2));
  nb.calc.lambda = calc(fmt(c.lambda, 5), fmt(c.uLambda, 2));
  nb.calc.ratioN = calc(fmt(c.ratioN, 4));
  nb.calc.ratioV = calc(fmt(c.ratioV, 4));
  nb.calc.ratioPol = calc(fmt(c.ratioPol, 4));
  nb.calc.eRatio = calc(fmt(c.eRatio, 4));
  nb.mcq1 = 'zero';
  nb.mcq2 = 'work';
  nb.contrastText = 'El primer lóbulo salió negativo, como predijo ε = −dΛ/dt con el norte hacia la bobina. El pico creció en proporción a la rapidez, el área del lóbulo se mantuvo (vale Λ máx) y se duplicó con la bobina de 400 vueltas; al invertir el imán todo cambió de signo. Con la bobina cerrada el carro salió más lento y la energía eléctrica coincidió con el trabajo de frenado.';
  nb.analysis = {
    q1: 'La rapidez cambia el pico (ε = −(dΛ/ds)·v) pero no el área; N multiplica el flujo enlazado y por eso el área y el pico se duplican con 400 vueltas.',
    q2: 'La mayor diferencia entre ideal y ensayo viene del rozamiento de rodadura del carro y del muestreo finito del pico.',
    q3: 'La interpretación vale con el imán y la bobina coaxiales, sin hierro cerca y con el registrador muestreando al menos 12 puntos por lóbulo.',
    q4: 'Medir la fem moviendo la bobina con el imán quieto, o usar una bobina de otro radio y comparar el área con Λ máx calculado.',
    q5: 'Cada valor de la tabla viene de una lectura con su número de registro, instrumento, configuración y tic de la cinta; no hay números escritos a mano.',
  };
  nb.closure = 'Registrador apagado, puntas, codificador y carga desconectados, carro quieto, imán con su guarda y bobinas devueltas al portabobinas; sin incidentes.';
  return nb;
}
