/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F28World } from '../../simulation/f28-world/types';
import { emptyF28Notebook, type F28Notebook } from './notebook';
import {
  expectedCalcF28, expectedCalibF28, expectedDistF28, expectedFilterF28, expectedLineF28, expectedMalusF28, expectedPanelF28,
} from './expected-results';
import type { RouteIdsF28 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F28World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF28(w: F28World, ids: RouteIdsF28, nb: F28Notebook = emptyF28Notebook()): F28Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Qué longitudes de onda faltan en el espectro del Sol y cómo cae la iluminación de una lámpara con la distancia?',
    prediction: 'Con 600 líneas/mm (d ≈ 1,667 µm) la verde del Hg sale a ≈ 19,1° en el primer orden; las líneas oscuras del Sol (Hα 656 nm, D 589 nm, Hβ 486 nm) salen a ≈ 23,2°, 20,7° y 16,9°. Una lámpara chica se comporta como fuente puntual: E ∝ 1/r², pendiente −2 en log–log; un panel grande cerca no. Dos polarizadores siguen cos²θ.',
  };
  const s12 = Math.sqrt(12);
  const rows: Record<keyof F28Notebook['instruments'], [string, string, string]> = {
    encoder: [String(p.enc.resDeg), p.uB.encDeg.toFixed(4), p.calibration.arm01 ?? 'verified'],
    detector: ['1', (1 / s12).toFixed(3), p.calibration.readout01 ?? 'hypothetical'],
    lux: [String(p.lux.res[1]), (p.lux.res[1] / s12).toFixed(3), p.calibration.lux01 ?? 'pending'],
    radiometer: [String(p.lux.irrRes), (p.lux.irrRes / s12).toFixed(4), p.calibration.lux01 ?? 'pending'],
    rail: [String(p.rail.resCm), p.uB.rulerCm.toFixed(3), p.calibration.rail01 ?? 'verified'],
    ring: [String(p.pol.ringResDeg), p.uB.ringDeg.toFixed(3), p.calibration.pol1 ?? 'hypothetical'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F28Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.setup.linesMm = calc(String(p.linesPerMm));
  nb.calib = { plusIds: [0, 1, 2].map((i) => idOr(w, ids.hgPlus[i])), minusId: idOr(w, ids.hgMinus), d: '' };
  const cal = expectedCalibF28(w, nb);
  nb.calib.d = fmt(cal.d, 5);
  const c0 = expectedCalcF28(w, nb);
  nb.calc.d = calc(fmt(c0.d, 5), fmt(Math.max(c0.ud, 1e-4), 2));
  nb.lineRows = nb.lineRows.map((row, i) => {
    const r = { ...row, aId: idOr(w, ids.lines[i]) };
    const e = expectedLineF28(w, nb, r);
    return { ...r, order: Number.isFinite(e.order) ? String(e.order) : '', line: e.line ?? '', lambda: fmt(e.lambda, 5) };
  });
  nb.bgId = idOr(w, ids.bg);
  nb.unit = 'lx';
  nb.distRows = nb.distRows.map((row, i) => {
    const r = { ...row, xId: idOr(w, ids.distX[i]), oId: idOr(w, ids.origin), eId: idOr(w, ids.distE[i]) };
    const e = expectedDistF28(w, nb, r);
    return { ...r, range: Number.isFinite(e.range) ? String(e.range) : '', r: fmt(e.r, 4), e: fmt(e.E, 4) };
  });
  nb.panelRows = nb.panelRows.map((row, i) => {
    const r = { ...row, xId: idOr(w, ids.panelX[i]), eId: idOr(w, ids.panelE[i]) };
    const e = expectedPanelF28(w, nb, r);
    return { ...r, r: fmt(e.r, 4), e: fmt(e.E, 4) };
  });
  nb.irr = { eeId: idOr(w, ids.irrEe), lxId: idOr(w, ids.irrLx), K: '' };
  nb.malusRows = nb.malusRows.map((row, i) => ({ ...row, ringId: idOr(w, ids.ring[i]), eId: idOr(w, ids.malus[i]) }));
  nb.malusRows = nb.malusRows.map((row) => ({ ...row, ratio: fmt(expectedMalusF28(w, nb, row).ratio, 4) }));
  nb.filterRows = nb.filterRows.map((row, i) => {
    const eId = idOr(w, ids.filters[i]);
    return { ...row, color: w.readings[eId ?? '']?.setup?.filter ?? row.color, eId, T: fmt(expectedFilterF28(w, nb, eId), 4) };
  });
  const c = expectedCalcF28(w, nb);
  nb.irr.K = fmt(c.K, 4);
  nb.calc.slope = calc(fmt(c.slope, 4), fmt(Math.max(c.uSlope, 0.001), 2));
  nb.calc.Prad = calc(fmt(c.Prad, 4), fmt(c.uPrad, 2));
  nb.calc.K = calc(fmt(c.K, 4));
  nb.calc.panelRatio = calc(fmt(c.panelRatio, 4));
  nb.calc.malus60 = calc(fmt(c.malus60, 4));
  nb.calc.solarRatio = calc(fmt(c.solarRatio, 6));
  nb.mcq1 = 'photopic';
  nb.mcq2 = 'irradiance';
  nb.contrastText = 'La calibración con la verde del Hg dio un paso d compatible con 600 líneas/mm dentro de la tolerancia de fábrica, y con ese d las líneas oscuras del Sol cayeron en Hα, D y Hβ. La lámpara siguió 1/r² (pendiente ≈ −2) una vez restado el fondo; el panel cerca no, porque es una fuente extendida. Con dos polarizadores la lectura siguió cos²θ salvo una pequeña fuga cruzada.';
  nb.analysis = {
    q1: 'El ángulo de cada línea solo depende de d y de λ (d·sen θ = mλ); la iluminancia en el riel depende de la potencia de la lámpara, de la distancia al filamento y de la respuesta del ojo (V(λ)).',
    q2: 'El cero del codificador y el cero de oscuridad: sin ellos todos los ángulos quedan corridos y las cuentas arrastran la oscuridad. En el riel, medir r desde el filamento y no desde la carcasa.',
    q3: 'El mayor residual vino del fondo de la sala en las distancias grandes y del ancho instrumental de las líneas (rendija de 100 µm) al buscar el mínimo de cada línea de Fraunhofer.',
    q4: 'La ley 1/r² vale solo lejos de la fuente comparado con su tamaño: con el panel de 15 cm a menos de unos 20 cm no vale. Para el Sol, 1 m en el aula no cambia nada: el cociente es 1 hasta la décima cifra.',
  };
  nb.closure = 'Obturador cerrado y simulador apagado, lámpara de Hg apagada y fría antes de retirarla, fuente del riel en cero y apagada, polarizadores y filtro en la bandeja, tapa del sensor puesta, instrumentos apagados; sin incidentes.';
  return nb;
}
