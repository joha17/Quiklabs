/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F26World } from '../../simulation/f26-world/types';
import { emptyF26Notebook, type F26Notebook } from './notebook';
import { expectedCalcF26, expectedQuarterF26, expectedTrialF26 } from './expected-results';
import type { RouteIdsF26 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, unit: string, uncertainty = '') => ({ value, uncertainty, unit, readingId: null });
const idOr = (w: F26World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF26(w: F26World, ids: RouteIdsF26, nb: F26Notebook = emptyF26Notebook()): F26Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo oscila la energía entre el capacitor y la bobina de un circuito LC, y de qué depende su frecuencia?',
    prediction: 'Con L = 100 mH y C = 100 µF, f₀ = 1/(2π√(LC)) ≈ 50 Hz; con 47 µF la frecuencia sube en √(100/47) ≈ 1,46 y con 220 mH baja en √2,2 ≈ 1,48. La corriente queda 90° adelantada respecto de v_C, y la resistencia de la bobina hace que la amplitud decaiga sin cambiar casi el período.',
  };
  const s12 = Math.sqrt(12);
  const lsb = (2 * 2 * (p.scope.divsV / 2)) / 1024;
  const rows: Record<keyof F26Notebook['instruments'], [string, string, string]> = {
    dmm: [String(p.dmm.vRes), p.uB.volt.toFixed(4), 'verified'],
    scope: [lsb.toFixed(4), (lsb / s12).toFixed(4), 'verified'],
    clamp: [String(p.clamp.sens), '0.002', 'verified'],
    supply: [String(p.supply.vRes), (p.supply.vRes / s12).toFixed(4), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F26Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.comp = { cId: idOr(w, ids.c), lId: idOr(w, ids.l), rId: idOr(w, ids.r), v0Id: idOr(w, ids.v0) };
  nb.trials = nb.trials.map((row, i) => {
    const t = ids.trials[i];
    const r = { ...row, periodId: idOr(w, t?.T), vpkId: idOr(w, t?.vpk), ipkId: idOr(w, t?.ipk) };
    const e = expectedTrialF26(w, r);
    return { ...r, f: fmt(e.f, 5), I: fmt(e.I, 4) };
  });
  nb.decay = { pkIds: nb.decay.pkIds.map((_, i) => idOr(w, ids.decay[i])) };
  nb.quarter = { ...nb.quarter, vId: idOr(w, ids.qv), iId: idOr(w, ids.qi) };
  const q = expectedQuarterF26(w, nb);
  nb.quarter = { ...nb.quarter, UC: fmt(q.UC, 4), UL: fmt(q.UL, 4) };
  const c = expectedCalcF26(w, nb);
  nb.calc.f0pred = calc(fmt(c.f0pred, 5), 'Hz', fmt(c.uF0pred, 2));
  nb.calc.fMeas = calc(fmt(c.fMeas, 5), 'Hz', fmt(c.uFMeas, 2));
  nb.calc.diff = calc(fmt(c.diff, 3), '%');
  nb.calc.U0 = calc(fmt(c.U0 * 1000, 5), 'mJ', fmt(c.uU0 * 1000, 2));
  nb.calc.ULq = calc(fmt(c.ULq * 1000, 4), 'mJ');
  nb.calc.Reff = calc(fmt(c.Reff, 4), 'Ω', fmt(c.uReff, 2));
  nb.mcq1 = '90';
  nb.mcq2 = 'half';
  nb.mcq3 = 'decreases';
  nb.contrastText = 'La frecuencia medida con el período de varios ciclos coincidió con 1/(2π√(LC)) dentro de la tolerancia de los componentes; con 47 µF la oscilación fue más rápida y con 220 mH más lenta, en la proporción de √(LC). Un cuarto de período después del pico de v_C la tensión pasó por cero y la corriente fue máxima: la energía del capacitor estaba en la bobina, algo menor por lo disipado en su resistencia.';
  nb.analysis = {
    q1: 'La frecuencia depende solo del producto LC: cambiar C de 100 a 47 µF la subió en √(100/47) y duplicar L la bajó en √2,2; la tensión de carga solo cambia la amplitud.',
    q2: 'La corriente queda 90° adelantada respecto de v_C: cuando v_C es máxima la corriente es cero y viceversa, porque i = −C·dv_C/dt.',
    q3: 'Los picos de v_C bajan en progresión geométrica; el decremento logarítmico da R efectiva ≈ 2Lδ/T, un poco mayor que la R de la bobina por las pérdidas del núcleo y los contactos.',
    q4: 'La tolerancia de C (±5 %) y de L (±3 %) explica la mayor parte de la diferencia entre f medida y predicha; la cuantización del osciloscopio aporta mucho menos al medir varios ciclos.',
    q5: 'Abrir S2 con corriente en la bobina produce una sobretensión L·di/dt: por eso se espera a que la oscilación se extinga y se descarga el capacitor con la barrera antes de tocarlo.',
  };
  nb.closure = 'Fuente apagada, S1 y S2 abiertos con la corriente ya extinguida, capacitor descargado con la barrera antes de desarmar, multímetro apagado; sin incidentes.';
  return nb;
}
