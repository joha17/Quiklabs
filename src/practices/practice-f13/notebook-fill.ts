/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F13World } from '../../simulation/f13-world/types';
import { emptyF13Notebook, type F13Notebook } from './notebook';
import { expectedCalcF13, expectedDynRowF13, expectedOscF13, expectedPendRowF13, expectedStaticRowF13 } from './expected-results';
import type { RouteIdsF13 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const imp = (w: F13World, id: string | undefined) => ({ value: id && w.readings[id] ? String(w.readings[id].value) : '', uncertainty: '', readingId: id && w.readings[id] ? id : null });
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F13World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF13(w: F13World, ids: RouteIdsF13, nb: F13Notebook = emptyF13Notebook()): F13Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo dependen el periodo de la masa colgada del resorte y el periodo del péndulo de la longitud y de la amplitud?',
    prediction: 'Con k = 40 N/m y 100 g, T = 2π√(0,10/40) ≈ 0,314 s y T² crece en línea recta con m. El péndulo de 1,00 m oscila con T ≈ 2,006 s a 5°, independiente de la masa; a 60° el periodo es ≈ 7 % mayor (2,153 s) y a 0,50 m baja en √2.',
  };
  const rows: Record<keyof F13Notebook['instruments'], [string, string, string]> = {
    sensor: [String(p.sensor.resM), p.uB.sensorM.toFixed(5), 'pending'], logger: [String(1 / 50), (1 / 50 / Math.sqrt(12)).toFixed(4), 'hypothetical'],
    gate: [String(p.gateResS), String(p.uB.gateS), 'verified'], balance: [String(p.balance.resG), p.uB.balanceG.toFixed(4), 'verified'],
    scale: [String(p.scaleResCm), p.uB.scaleCm.toFixed(3), 'verified'], protractor: [String(p.protractorResDeg), p.uB.protractorDeg.toFixed(2), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F13Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.setup.mH = imp(w, ids.mH);
  nb.setup.m4 = imp(w, ids.m4);
  nb.staticRows = nb.staticRows.map((row, i) => {
    const r = { ...row, eqId: idOr(w, ids.eq[i]) };
    return { ...r, m: fmt(expectedStaticRowF13(w, nb, r).m, 6) };
  });
  nb.dynRows = nb.dynRows.map((row, i) => {
    const r = { ...row, aId: idOr(w, ids.ca[i]), bId: idOr(w, ids.cb[i]) };
    const e = expectedDynRowF13(w, nb, r);
    return { ...r, m: fmt(e.m, 6), N: Number.isFinite(e.N) ? String(e.N) : '', T: fmt(e.T, 6) };
  });
  nb.osc = { ...nb.osc, eqId: idOr(w, ids.eq[0]), c1Id: idOr(w, ids.ca[0]), c2Id: idOr(w, ids.cb[0]) };
  const o = expectedOscF13(w, nb);
  nb.osc = { ...nb.osc, A: fmt(o.A, 5), omega: fmt(o.omega, 6), phi: fmt(o.phi, 5), decay: fmt(o.decay, 4) };
  nb.pendRows = nb.pendRows.map((row, i) => {
    const r = { ...row, topId: idOr(w, ids.top[i]), botId: idOr(w, ids.bot[i]), angleId: idOr(w, ids.angle[i]), periodId: idOr(w, ids.period[i]) };
    const e = expectedPendRowF13(w, r);
    return { ...r, L: fmt(e.L, 6), Tpred: fmt(e.Tpred, 6) };
  });
  const c = expectedCalcF13(w, nb);
  nb.calc.kStatic = calc(fmt(c.kStatic, 5), fmt(c.uKStatic, 2));
  nb.calc.kDyn = calc(fmt(c.kDyn, 5), fmt(c.uKDyn, 2));
  nb.calc.g = calc(fmt(c.g, 5), fmt(c.uG, 2));
  nb.calc.f100 = calc(fmt(c.f100, 5));
  nb.calc.ratio = calc(fmt(c.ratio, 5));
  nb.mcq = 'damped';
  nb.contrastText = 'T² creció en línea recta con la masa y la constante de la pendiente coincidió con la del equilibrio dentro de la incertidumbre; la masa propia del resorte solo corre la ordenada. El péndulo a 5° dio g cercana a 9,81 m/s²; a 60° el periodo fue un 7 % mayor, como predice el periodo exacto y no la fórmula de ángulo pequeño. Con la aleta la amplitud decayó en pocos ciclos: ese registro no es un MAS.';
  nb.analysis = {
    q1: 'En el resorte la masa colgada controló el periodo (T ∝ √m); en el péndulo, la longitud y, por encima de unos 10°, la amplitud.',
    q2: 'La distancia de equilibrio fue la más sensible a la calibración: el cero y la escala del detector la corren; los tiempos de las crestas no dependen de ellos.',
    q3: 'El mayor residual vino de la resistencia del aire (y de la aleta), que hace decrecer la amplitud, y del muestreo finito de las crestas.',
    q4: 'El MAS deja de valer con amortiguamiento fuerte, si el resorte pasa su límite elástico o la carga se balancea; T = 2π√(L/g) solo vale para ángulos pequeños (menos de ~10°).',
  };
  nb.closure = 'Masa y balín detenidos antes de desmontar, registro cerrado, placa de referencia a un costado, protección en su anillo y bases aseguradas; sin incidentes.';
  return nb;
}
