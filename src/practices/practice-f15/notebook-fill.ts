/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F15World } from '../../simulation/f15-world/types';
import { emptyF15Notebook, type F15Notebook } from './notebook';
import { expectedBeatsF15, expectedCalcF15, expectedCalibF15, expectedPulseF15, expectedSoundF15, expectedStandF15 } from './expected-results';
import type { RouteIdsF15 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F15World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF15(w: F15World, ids: RouteIdsF15, nb: F15Notebook = emptyF15Notebook()): F15Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿De qué depende la rapidez de una onda en una cuerda y la del sonido en el aire, y qué se oye al sumar dos tonos cercanos?',
    prediction: 'Con T = 20 N y μ ≈ 5 g/m, v = √(T/μ) ≈ 63 m/s y f₁ = v/2L ≈ 15,8 Hz; el reflejo en el extremo fijo vuelve invertido. En el aire a 20 °C, c ≈ 343 m/s y sube ≈ 0,6 m/s por °C. Con 440 y 444 Hz se oyen 4 pulsaciones por segundo.',
  };
  const rows: Record<keyof F15Notebook['instruments'], [string, string, string]> = {
    dyn: [String(p.dyn.resN), p.uB.dynN.toFixed(3), 'pending'],
    balance: [String(p.balance.resG), p.uB.massG.toFixed(4), 'verified'],
    ruler: [String(p.rulerResCm), p.uB.rulerCm.toFixed(3), 'verified'],
    sensor: [String(p.sensor.resM * 1000), (p.sensor.resM * 1000 / Math.sqrt(12)).toFixed(4), 'pending'],
    logger: [String(1 / 16000), (1 / 16000 / Math.sqrt(12)).toExponential(2), 'hypothetical'],
    generator: ['0.1', (0.1 / Math.sqrt(12)).toFixed(3), 'verified'],
    thermo: [String(p.thermo.resC), p.uB.thermoC.toFixed(3), 'pending'],
    mic: [String(p.mic.resLow), (p.mic.resLow / Math.sqrt(12)).toFixed(4), 'hypothetical'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F15Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.setup.ell = calc(p.balance.sampleM.toFixed(3));
  nb.setup.tubeL = calc(p.tube.L.toFixed(3));
  nb.calib = { ...nb.calib, tId: idOr(w, ids.tension), mId: idOr(w, ids.mass), lId: idOr(w, ids.length) };
  const cal = expectedCalibF15(w, nb);
  nb.calib = { ...nb.calib, mu: fmt(cal.mu, 5), vPred: fmt(cal.v, 5), f1Pred: fmt(cal.f1, 5) };
  nb.pulse = { ...nb.pulse, x1Id: idOr(w, ids.x1), x2Id: idOr(w, ids.x2), aId: idOr(w, ids.arrA), bId: idOr(w, ids.arrB), rId: idOr(w, ids.refl) };
  const pu = expectedPulseF15(w, nb.pulse);
  nb.pulse = { ...nb.pulse, reflection: pu.reflection, dt: fmt(pu.dt, 6), v: fmt(pu.v, 5) };
  nb.standRows = nb.standRows.map((row, i) => {
    const r = { ...row, fId: idOr(w, ids.drive[i]), aId: idOr(w, ids.anti[i]), bId: idOr(w, ids.node[i]) };
    const e = expectedStandF15(w, nb, r);
    return { ...r, n: Number.isFinite(e.n) ? String(e.n) : '', lambda: fmt(e.lambda, 5), v: fmt(e.v, 5) };
  });
  nb.soundRows = nb.soundRows.map((row, i) => {
    const r = { ...row, tempId: idOr(w, ids.temp[i]), d1Id: idOr(w, ids.d1[i]), d2Id: idOr(w, ids.d2[i]), t1Id: idOr(w, ids.t1[i]), t2Id: idOr(w, ids.t2[i]) };
    const e = expectedSoundF15(w, r);
    return { ...r, c: fmt(e.c, 5), cPred: fmt(e.cPred, 5) };
  });
  nb.beats = { ...nb.beats, f1Id: idOr(w, ids.f1), f2Id: idOr(w, ids.f2), aId: idOr(w, ids.envA), bId: idOr(w, ids.envB) };
  const be = expectedBeatsF15(w, nb.beats);
  nb.beats = { ...nb.beats, N: Number.isFinite(be.N) ? String(be.N) : '', fBeat: fmt(be.fBeat, 5) };
  const c = expectedCalcF15(w, nb);
  nb.calc.mu = calc(fmt(c.mu, 5), fmt(c.uMu, 2));
  nb.calc.v = calc(fmt(c.v, 5), fmt(c.uV, 2));
  nb.calc.vStand = calc(fmt(c.vStand, 5));
  nb.calc.c = calc(fmt(c.c, 5), fmt(c.uC, 2));
  nb.calc.dcdT = calc(fmt(c.dcdT, 4));
  nb.calc.fTube = calc(fmt(c.fTube, 5));
  nb.calc.fBeat = calc(fmt(c.fBeat, 5), fmt(c.uFBeat, 2));
  nb.calc.eRatio = calc(fmt(c.eRatio, 4));
  nb.mcq1 = 'amplitude';
  nb.mcq2 = 'longitudinal';
  nb.contrastText = 'La rapidez del pulso entre los dos sensores coincidió con √(T/μ) dentro de la incertidumbre, y los tres modos dieron la misma v = λf. El reflejo en el extremo fijo volvió invertido. En el tubo, c coincidió con 331,3 + 0,606·T y subió al calentar el aire. Las pulsaciones tuvieron la frecuencia de la diferencia de los dos diapasones, no la suma.';
  nb.analysis = {
    q1: 'La tensión y la masa por unidad de longitud fijaron la rapidez en la cuerda; la temperatura del aire fijó la del sonido; la diferencia de frecuencias fijó las pulsaciones.',
    q2: 'La escala de los sensores ópticos fue lo más sensible a la calibración: sin el bloque patrón todas las amplitudes quedan multiplicadas por su factor.',
    q3: 'El mayor residual vino del muestreo finito de las llegadas del clic (una muestra de 1/16000 s sobre 2,3 ms) y de la μ medida con una muestra distinta de la cuerda montada.',
    q4: 'v = √(T/μ) deja de valer con la cuerda floja o con amplitudes grandes (la tensión cambia al estirarse); la fórmula de las pulsaciones no vale si se muestrea por debajo de Nyquist.',
  };
  nb.closure = 'Vibrador y calefactor apagados, cuerda quieta y destensada antes de desmontar, diapasones callados, bloque patrón guardado y registro cortado; sin incidentes.';
  return nb;
}
