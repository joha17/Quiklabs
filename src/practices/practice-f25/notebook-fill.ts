/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F25World } from '../../simulation/f25-world/types';
import { emptyF25Notebook, type F25Notebook } from './notebook';
import { expectedCalcF25, expectedDecayF25, expectedRiseF25 } from './expected-results';
import type { RouteIdsF25 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, unit: string, uncertainty = '') => ({ value, uncertainty, readingId: null, unit });
const idOr = (w: F25World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF25(w: F25World, ids: RouteIdsF25, nb: F25Notebook = emptyF25Notebook()): F25Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo crece y cómo se extingue la corriente en un circuito RL serie, y cuánta energía guarda la bobina?',
    prediction: 'Con L = 0,30 H y R_tot ≈ 6 Ω (5 Ω del resistor y 1 Ω del bobinado), τ = L/R_tot ≈ 50 ms: a t = τ la corriente llega al 63 % de V/R_tot y en la extinción cae al 37 %; con 10 Ω, τ ≈ 27 ms. A 10 V la corriente final es ≈ 1,6 A y la bobina guarda ½LI² ≈ 0,4 J, que se disipa al descargarla.',
  };
  const s12 = Math.sqrt(12);
  const rows: Record<keyof F25Notebook['instruments'], [string, string, string]> = {
    dmm: [String(p.dmm.vRes), p.uB.volt.toFixed(4), 'verified'],
    scope: [((5 * p.scope.divsV) / 1024).toFixed(4), ((5 * p.scope.divsV) / 1024 / s12).toFixed(4), 'verified'],
    iprobe: [String(p.sensor.aRes), p.uB.probeA.toFixed(4), w.probeCalibrated ? 'verified' : 'pending'],
    supply: [String(p.supply.vRes), (p.supply.vRes / s12).toFixed(4), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F25Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  const coil = w.readings[ids.rL]?.setup?.coil ?? 'l300';
  nb.comp = { rLId: idOr(w, ids.rL), rId: idOr(w, ids.r1), lNom: String(w.coils[coil]?.nominal ?? 0.3), rSense: String(p.sensor.R) };
  nb.riseRows = nb.riseRows.map((row, i) => {
    const r = { ...row, infId: idOr(w, ids.inf[i]), crossId: idOr(w, ids.cross[i]) };
    return { ...r, tau: fmt(expectedRiseF25(w, r).tau, 5) };
  });
  nb.steady = { vLId: idOr(w, ids.vL), vRId: idOr(w, ids.vR) };
  const rIds = [ids.r1, ids.r2];
  nb.decayRows = nb.decayRows.map((row, i) => {
    const r = { ...row, i0Id: idOr(w, ids.i0[i]), crossId: idOr(w, ids.dCross[i]), rId: idOr(w, rIds[i]) };
    return { ...r, tau: fmt(expectedDecayF25(w, r).tau, 5) };
  });
  const c = expectedCalcF25(w, nb);
  nb.calc.rtot = calc(fmt(c.rtot, 5), 'Ω');
  nb.calc.tauPred = calc(fmt(c.tauPred * 1000, 5), 'ms');
  nb.calc.tau = calc(fmt(c.tau * 1000, 5), 'ms', fmt(c.uTau * 1000, 2));
  nb.calc.L = calc(fmt(c.L, 5), 'H', fmt(c.uL, 2));
  nb.calc.iInf = calc(fmt(c.iInf, 5), 'A');
  nb.calc.U = calc(fmt(c.U * 1000, 5), 'mJ', fmt(c.uU * 1000, 2));
  nb.mcq1 = 'source';
  nb.mcq2 = 'spark';
  nb.mcq3 = 'rl';
  nb.contrastText = 'Los tres ascensos dieron la misma τ dentro de su incertidumbre, y coincide con L/R_tot cuando R_tot incluye el bobinado y el sensor de corriente. La extinción por el contacto de descarga tuvo la misma τ que el ascenso; con 10 Ω fue proporcionalmente más rápida. En régimen la bobina real no tiene tensión nula: queda R_L·I∞.';
  nb.analysis = {
    q1: 'Al pasar de 5 a 10 Ω la constante bajó como predice τ = L/R_tot; la corriente final también bajó como V/R_tot.',
    q2: 'La resistencia del bobinado (≈ 1 Ω de 6) y la tolerancia de L (±5 %) explican la mayor diferencia entre la τ ideal y la medida; el muestreo del osciloscopio aporta mucho menos.',
    q3: 'El modelo vale mientras L no dependa de la corriente: la bobina de núcleo saturable por encima de 0,8 A no da una exponencial.',
    q4: 'Cambiar la bobina por la de 0,15 H y repetir el ascenso con el mismo resistor debería reducir τ a la mitad sin repetir el mismo montaje.',
    q5: 'Cada valor de la libreta está importado de una lectura con su registro, su instante, su instrumento y su montaje en la cinta del intento.',
  };
  nb.closure = 'Conmutador en descarga, fuente apagada, corriente de la bobina en cero antes de abrir el lazo, multímetro apagado y puntas guardadas; sin chispas ni incidentes.';
  return nb;
}
