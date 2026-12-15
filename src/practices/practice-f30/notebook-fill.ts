/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F30World } from '../../simulation/f30-world/types';
import { emptyF30Notebook, type F30Notebook } from './notebook';
import { expectedCalcF30, expectedDistF30, expectedDoubleF30, expectedSingleF30 } from './expected-results';
import type { RouteIdsF30 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '', unit = '') => ({ value, uncertainty, unit, readingId: null });
const idOr = (w: F30World, id: string | undefined) => (id && w.readings[id] ? id : null);
/** Longitud en mm (las celdas de a y d se escriben en mm). */
const mm = (m: number, d = 4) => fmt(m * 1000, d);

export function fillNotebookF30(w: F30World, ids: RouteIdsF30, nb: F30Notebook = emptyF30Notebook()): F30Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo dependen la mancha central de una rendija y la interfranja de dos rendijas del ancho, de la separación, de la distancia y de la longitud de onda?',
    prediction: 'Con a = 0,10 mm, λ = 650 nm y D = 2 m el primer mínimo queda a ≈ 13 mm del centro y al cerrar la rendija a la mitad se va al doble. Con d = 0,25 mm la interfranja es λD/d ≈ 5,2 mm: crece con D, baja con d y es menor con el verde.',
  };
  const s12 = Math.sqrt(12);
  const rows: Record<keyof F30Notebook['instruments'], [string, string, string]> = {
    laser: [String(p.laser.certNm), p.uB.lambdaNm.toFixed(2), 'verified'],
    micrometer: [String(p.slit.resMm), p.uB.aMm.toFixed(4), 'pending'],
    slide: ['0.01', (0.01 / s12).toFixed(4), 'hypothetical'],
    tape: [String(p.tape.resCm), p.uB.dCm.toFixed(3), 'verified'],
    stage: [String(p.stage.resMm), p.uB.yMm.toFixed(4), 'pending'],
    meter: [String(p.meter.resMv), (p.meter.resMv / s12).toFixed(3), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F30Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.align = { nearId: idOr(w, ids.spotNear), farId: idOr(w, ids.spotFar) };
  nb.singleRows = nb.singleRows.map((row, i) => {
    const s = ids.single[i];
    const r = { ...row, wId: idOr(w, s?.src), dId: idOr(w, s?.d), lId: idOr(w, s?.l), plusId: idOr(w, s?.plus), minusId: idOr(w, s?.minus) };
    const e = expectedSingleF30(w, r);
    return { ...r, m: Number.isFinite(e.m) ? String(e.m) : '', y: fmt(e.y, 5), a: mm(e.a), aUnit: Number.isFinite(e.a) ? 'mm' : '' };
  });
  nb.doubleRows = nb.doubleRows.map((row, i) => {
    const s = ids.double[i];
    const r = { ...row, pId: idOr(w, s?.src), dId: idOr(w, s?.d), lId: idOr(w, s?.l), plusId: idOr(w, s?.plus), minusId: idOr(w, s?.minus) };
    const e = expectedDoubleF30(w, r);
    return { ...r, n: Number.isFinite(e.n) ? String(e.n) : '', dy: fmt(e.dy, 5), d: mm(e.d), dUnit: Number.isFinite(e.d) ? 'mm' : '' };
  });
  nb.distRows = nb.distRows.map((row, i) => {
    const s = ids.dist[i];
    const r = { ...row, dId: idOr(w, s?.d), plusId: idOr(w, s?.plus), minusId: idOr(w, s?.minus) };
    const e = expectedDistF30(w, r);
    return { ...r, n: Number.isFinite(e.n) ? String(e.n) : '', dy: fmt(e.dy, 5) };
  });
  const c = expectedCalcF30(w, nb);
  nb.calc.a1 = calc(mm(c.a1), mm(c.uA1, 2), 'mm');
  nb.calc.a2 = calc(mm(c.a2), '', 'mm');
  nb.calc.ratio = calc(fmt(c.ratio, 4));
  nb.calc.dP1 = calc(mm(c.dP1), mm(c.uDP1, 2), 'mm');
  nb.calc.dP2 = calc(mm(c.dP2), '', 'mm');
  nb.calc.slope = calc(fmt(c.slope, 5));
  nb.calc.dFit = calc(mm(c.dFit), mm(c.uDFit, 2), 'mm');
  nb.calc.lambdaRatio = calc(fmt(c.lambdaRatio, 4));
  nb.calc.fresnel = calc(fmt(c.fresnel, 3));
  nb.mcq1 = 'widens';
  nb.mcq2 = 'halves';
  nb.mcq3 = 'noFringes';
  nb.contrastText = 'Al cerrar la rendija de 0,10 a 0,05 mm el primer mínimo se alejó casi al doble, como pide a sen θ = mλ. La interfranja de P1 bajó a la mitad con P2 (d doble), fue menor con el verde en la razón 532/650 y creció linealmente con D; la pendiente dio una d compatible con la de la etiqueta. El número de Fresnel quedó muy por debajo de 1: el régimen fue de Fraunhofer.';
  nb.analysis = {
    q1: 'El ancho a fijó la envolvente (mínimos en a sen θ = mλ) y la separación d fijó las franjas (máximos en d sen θ = nλ); D y λ escalan todo el patrón.',
    q2: 'La distancia D fue lo más sensible: medirla desde el índice del carro y no desde el plano de las rendijas agrega 3 cm y sesga a y d en 1,5 %.',
    q3: 'El mayor residual vino de la posición de los rasgos (paso de 0,1 mm, ruido del fotómetro y la pendiente de la envolvente que corre los máximos altos hacia adentro).',
    q4: 'La aproximación de Fraunhofer deja de valer cuando N_F = a²/(λD) se acerca a 1 (pantalla cerca o rendija ancha); y ≈ mλD/a deja de valer a ángulos de más de 0,05 rad.',
  };
  nb.closure = 'Obturador cerrado antes de cada cambio de módulo, módulos de vuelta en el estuche, láser apagado con la llave, carro trabado y luces encendidas; sin incidentes.';
  return nb;
}
