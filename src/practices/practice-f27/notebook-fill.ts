/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F27World } from '../../simulation/f27-world/types';
import { emptyF27Notebook, type F27Notebook } from './notebook';
import { expectedCalcF27, expectedRowF27, expectedTransientF27 } from './expected-results';
import type { RouteIdsF27 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F27World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF27(w: F27World, ids: RouteIdsF27, nb: F27Notebook = emptyF27Notebook()): F27Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿A qué frecuencia responde con más corriente un circuito RLC serie, qué tan aguda es esa respuesta y cómo se amortigua cuando se corta la excitación?',
    prediction: 'Con L ≈ 100 mH y C ≈ 0,1 µF, f₀ = 1/(2π√LC) ≈ 1,59 kHz: ahí V_R es máxima y está en fase con la entrada; por debajo la corriente adelanta (capacitivo) y por encima atrasa (inductivo). Con R total ≈ 190 Ω, Q ≈ 5 y el timbre tras un escalón decae en unos pocos ciclos.',
  };
  const s12 = Math.sqrt(12);
  const rows: Record<keyof F27Notebook['instruments'], [string, string, string]> = {
    lcr: ['4 cifras', String(p.uB.lcrRel), 'verified'],
    scope: [((0.5 * p.scope.divsV) / 1024).toFixed(4), p.uB.volt.toFixed(4), 'verified'],
    gen: ['1 Hz', String(p.gen.freqErr), 'verified'],
    dmm: [String(p.dmm.vRes), (p.dmm.vRes / s12).toFixed(5), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F27Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.comp = { rId: idOr(w, ids.r), lId: idOr(w, ids.l), cId: idOr(w, ids.c) };
  nb.sweepRows = nb.sweepRows.map((row, i) => {
    const r = { ...row, fId: idOr(w, ids.f[i]), vinId: idOr(w, ids.vin[i]), vrId: idOr(w, ids.vr[i]), phId: idOr(w, ids.ph[i]) };
    return { ...r, irms: fmt(expectedRowF27(w, nb, r).irms, 4) };
  });
  nb.resIds = nb.resIds.map((_, i) => idOr(w, ids.res[i]));
  nb.transient = { pIds: nb.transient.pIds.map((_, i) => idOr(w, ids.peaks[i])), td: '', alpha: '' };
  const tr = expectedTransientF27(w, nb.transient);
  nb.transient.td = fmt(tr.td, 4);
  nb.transient.alpha = fmt(tr.alpha, 4);
  nb.swapId = idOr(w, ids.swap);
  const c = expectedCalcF27(w, nb);
  nb.calc.f0Pred = calc(fmt(c.f0Pred, 5), fmt(c.uF0Pred, 2));
  nb.f0Unit = 'Hz';
  nb.calc.f0Meas = calc(fmt(c.f0Meas, 5), fmt(c.uF0Meas, 2));
  nb.calc.qTh = calc(fmt(c.qTh, 4));
  nb.calc.qBw = calc(fmt(c.qBw, 4), fmt(c.uQBw, 2));
  nb.calc.qTr = calc(fmt(c.qTr, 4));
  nb.calc.irmsRes = calc(fmt(c.irmsRes, 4));
  nb.calc.pRes = calc(fmt(c.pRes, 4));
  nb.calc.pLow = calc(fmt(c.pLow, 4));
  nb.mcq1 = 'zero';
  nb.mcq2 = 'same';
  nb.mcq3 = 'inductive';
  nb.contrastText = 'El máximo de V_R quedó en la fila más cercana a la f₀ predicha con L y C del LCR, dentro de la separación entre filas, y la fase cruzó cero allí. El Q del ancho de banda y el del decremento del timbre coinciden con ω₀L dividido por la resistencia TOTAL (resistor, bobina y salida del generador); con solo el resistor saldría casi el doble. Al permutar L y C, V_R en f₀ no cambió.';
  nb.analysis = {
    q1: 'f₀ depende solo de L·C: con otro capacitor (0,22 µF) baja en √2,2; la resistencia no mueve f₀ (en serie ideal) pero ensancha el pico y baja Q.',
    q2: 'La mayor diferencia con el ideal viene de la resistencia de la bobina y de la salida de 50 Ω del generador, que bajan Q y V_R en resonancia.',
    q3: 'La interpretación vale en régimen lineal: corrientes bajo la saturación del núcleo, frecuencias donde las capacitancias parásitas no cuentan y medidas ya estacionarias.',
    q4: 'El decremento del timbre con la cuadrada mide Q sin barrer frecuencias; cambiar el capacitor y ver que f₀ escala como 1/√C lo comprueba de forma independiente.',
    q5: 'Cada lectura tiene su registro del osciloscopio con disparo, su instante y su instrumento; las celdas importadas guardan el identificador de la lectura.',
  };
  nb.closure = 'Generador apagado, capacitor descargado con la llave antes de tocar los módulos, multímetro apagado y puntas en su gancho; sin incidentes.';
  return nb;
}
