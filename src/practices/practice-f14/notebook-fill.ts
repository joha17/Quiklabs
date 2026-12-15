/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F14World } from '../../simulation/f14-world/types';
import { emptyF14Notebook, type F14Notebook } from './notebook';
import { expectedCalcF14, expectedForcedRowF14, expectedFreeF14, expectedRegimesF14, f0ExpectedF14 } from './expected-results';
import { ROUTE_SWEEP_F14 } from './index';
import type { RouteIdsF14 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F14World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF14(w: F14World, ids: RouteIdsF14, nb: F14Notebook = emptyF14Notebook()): F14Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo se reparte y se pierde la energía del oscilador según el amortiguamiento, y cómo responde a una fuerza periódica?',
    prediction: 'Con m = 0,20 kg y k = 20 N/m, ω₀ = 10 rad/s (f₀ ≈ 1,59 Hz). Sin émbolo la energía se conserva; con b = 0,4 kg/s la amplitud cae como e^(−t) y la energía como e^(−2t); el crítico está en b = 4 kg/s. Forzado con F₀ = 0,20 N, la amplitud máxima ≈ F₀/(bω₀) = 5 cm, cerca de 1,58 Hz.',
  };
  const rows: Record<keyof F14Notebook['instruments'], [string, string, string]> = {
    camera: [String(p.camera.resM[1]), p.uB.cameraM.toFixed(6), 'pending'], force: [String(p.force.resN), p.uB.forceN.toFixed(4), 'hypothetical'],
    logger: [String(1 / 50), (1 / 50 / Math.sqrt(12)).toFixed(4), 'hypothetical'], dial: [String(p.dialResKgS), p.uB.dialKgS.toFixed(3), 'pending'],
    encoder: ['0.01', p.uB.encoderHz.toFixed(4), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F14Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.setup.m = calc(String(p.m));
  nb.setup.a = calc(String(ROUTE_SWEEP_F14.ampCm));
  nb.kRows = nb.kRows.map((_, i) => ({ posId: idOr(w, ids.pos[i]), forceId: idOr(w, ids.force[i]) }));
  nb.setup.F0 = calc(fmt(f0ExpectedF14(w, nb), 5));
  nb.free = { ...nb.free, aId: idOr(w, ids.freeA), bId: idOr(w, ids.freeB), vId: idOr(w, ids.speed) };
  const fe = expectedFreeF14(w, nb);
  nb.free = { ...nb.free, N: Number.isFinite(fe.N) ? String(fe.N) : '', T: fmt(fe.T, 6), U: fmt(fe.U, 5), K: fmt(fe.K, 5) };
  nb.damped = { aId: idOr(w, ids.dampA), bId: idOr(w, ids.dampB) };
  nb.regRows = nb.regRows.map((_, i) => ({ dialId: idOr(w, ids.dial[i]), settleId: idOr(w, ids.settle[i]), cls: '' }));
  const reg = expectedRegimesF14(w, nb);
  nb.regRows = nb.regRows.map((r, i) => ({ ...r, cls: reg[i].cls ?? '' }));
  // Seis filas del barrido: se descarta la segunda frecuencia (la que menos aporta lejos del pico).
  const steady = ids.steady.filter((id) => w.readings[id]);
  const pick = steady.length > nb.forcedRows.length ? steady.filter((_, i) => i !== 1) : steady;
  nb.forcedRows = nb.forcedRows.map((row, i) => {
    const r = { ...row, steadyId: idOr(w, pick[i]) };
    const e = expectedForcedRowF14(w, nb, r);
    return { ...r, omega: fmt(e.omega, 6), Xpred: fmt(e.Xpred, 5) };
  });
  const c = expectedCalcF14(w, nb);
  nb.calc.k = calc(fmt(c.k, 5), fmt(c.uK, 2));
  nb.calc.f0 = calc(fmt(c.f0, 5), fmt(c.uF0, 2));
  nb.calc.b = calc(fmt(c.b, 5), fmt(c.uBb, 2));
  nb.calc.zeta = calc(fmt(c.zeta, 4));
  nb.calc.eRatio = calc(fmt(c.eRatio, 4));
  nb.calc.heat = calc(fmt(c.heat, 4));
  nb.calc.fPeak = calc(fmt(c.fPeak, 5));
  nb.calc.P = calc(fmt(c.P, 4));
  nb.mcq = 'damper';
  nb.contrastText = 'Sin émbolo la amplitud se mantuvo diez ciclos y la energía potencial en la cresta coincidió con la cinética en el cruce: la energía se conservó dentro de la incertidumbre. Con el émbolo la amplitud cayó como una exponencial y el b medido difiere del dial, que está pendiente de calibración. El dial crítico no cruzó y se asentó antes que el sobreamortiguado. Forzado, la amplitud fue máxima un poco por debajo de f₀ y el desfase pasó de casi 0° a casi 180°.';
  nb.analysis = {
    q1: 'El coeficiente b controló todo: la envolvente, el régimen (sub, crítico o sobre) y la altura y el ancho del pico de resonancia.',
    q2: 'El b del dial fue lo más sensible a la calibración: el émbolo no frena lo que marca; también la escala de la cámara afecta las amplitudes.',
    q3: 'El mayor residual vino de usar el b del registro libre amortiguado para predecir el forzado, y del muestreo finito de las crestas.',
    q4: 'Las fórmulas dejan de valer si el carro golpea los topes (no lineal), si b cambia durante el ensayo o si la envolvente exponencial se aplica al régimen crítico o sobreamortiguado.',
  };
  nb.closure = 'Motor apagado y desembragado, carro detenido antes de desmontar, registro cortado, tarjeta a un costado, topes firmes, cubierta cerrada y base asegurada; sin incidentes.';
  return nb;
}
