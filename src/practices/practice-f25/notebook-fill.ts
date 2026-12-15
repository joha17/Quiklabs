/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F25World } from '../../simulation/f25-world/types';
import { emptyF25Notebook, type F25Notebook } from './notebook';
import { expectedCalcF25, expectedChargeF25, expectedDischargeF25, expectedPlateF25, expectedSquareF25 } from './expected-results';
import type { RouteIdsF25 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F25World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF25(w: F25World, ids: RouteIdsF25, nb: F25Notebook = emptyF25Notebook()): F25Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo se carga y se descarga un capacitor a través de un resistor, y qué le hace un dieléctrico a la capacitancia?',
    prediction: 'Con R = 100 kΩ y C = 10 µF, τ = RC ≈ 1 s: a t = τ la carga llega al 63 % de la fuente y la descarga baja al 37 %; con 56 kΩ, τ ≈ 0,56 s. Las placas de 10 × 10 cm a 4 mm tienen unos 22 pF; con la lámina de εr ≈ 2,5 la capacitancia sube unas 2,5 veces, a V fija la carga y la energía suben y a Q fija la tensión sube al sacar la lámina.',
  };
  const s12 = Math.sqrt(12);
  const rows: Record<keyof F25Notebook['instruments'], [string, string, string]> = {
    dmm: [String(p.dmm.vRes), p.uB.volt.toFixed(4), 'verified'],
    scope: [((2 * p.scope.divsV) / 1024).toFixed(4), ((2 * p.scope.divsV) / 1024 / s12).toFixed(4), 'verified'],
    elec: [String(p.elec.qRes * 1e9), p.uB.chargeNc.toFixed(5), 'pending'],
    vernier: [String(p.plates.vernierResMm), p.uB.gapMm.toFixed(3), 'pending'],
    supply: [String(p.supply.vRes), (p.supply.vRes / s12).toFixed(4), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F25Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.setup.side = calc(p.plates.a.toFixed(3));
  nb.setup.slabT = calc(p.plates.slabT.toFixed(4));
  nb.comp = { r1Id: idOr(w, ids.r1), r2Id: idOr(w, ids.r2), v0Id: idOr(w, ids.v0), cNom: (w.caps.c10u?.nominal ?? 1e-5).toExponential(2) };
  nb.charge = { pIds: ids.pts.map((id) => idOr(w, id)), infId: idOr(w, ids.inf), crossId: idOr(w, ids.cross), tau: '' };
  nb.charge.tau = fmt(expectedChargeF25(w, nb.charge).tau, 5);
  const rIds = [ids.r1, ids.r2];
  nb.dischargeRows = nb.dischargeRows.map((row, i) => {
    const r = { ...row, v0Id: idOr(w, ids.disV0[i]), crossId: idOr(w, ids.disCross[i]), rId: idOr(w, rIds[i]) };
    const e = expectedDischargeF25(w, nb, r);
    return { ...r, tau: fmt(e.tau, 5), rc: fmt(e.rc, 5) };
  });
  nb.square = { ...nb.square, hiId: idOr(w, ids.sqHi), loId: idOr(w, ids.sqLo), crossId: idOr(w, ids.sqCross) };
  const sq = expectedSquareF25(w, nb.square);
  nb.square = { ...nb.square, vpp: fmt(sq.vpp, 4), tau: fmt(sq.tau, 4) };
  nb.plateRows = nb.plateRows.map((row, i) => {
    const r = { ...row, gapId: idOr(w, ids.gap), qId: idOr(w, ids.q[i]), vId: idOr(w, ids.v[i]) };
    const e = expectedPlateF25(w, r);
    return { ...r, cond: e.cond, C: fmt(e.C, 5), U: fmt(e.U, 5) };
  });
  const c = expectedCalcF25(w, nb);
  nb.calc.tau = calc(fmt(c.tau, 5), fmt(c.uTau, 2));
  nb.calc.rc = calc(fmt(c.rc, 5));
  nb.calc.q = calc(fmt(c.q, 5));
  nb.calc.cAirPred = calc(fmt(c.cAirPred, 5), fmt(c.uCAirPred, 2));
  nb.calc.cAir = calc(fmt(c.cAir, 5), fmt(c.uCAir, 2));
  nb.calc.er = calc(fmt(c.er, 4), fmt(c.uEr, 2));
  nb.calc.uRatio = calc(fmt(c.uRatio, 4));
  nb.mcq1 = 'decays';
  nb.mcq2 = 'continuous';
  nb.mcq3 = 'increases';
  nb.contrastText = 'La τ medida con el cruce del 63 % coincidió con R·C dentro de la tolerancia del capacitor (±10 %), y la descarga con 56 kΩ fue proporcionalmente más rápida. En la onda cuadrada v_C no saltó en los flancos. La capacitancia de las placas con aire quedó algo por encima de ε₀A/d por el campo de borde, y con la lámina subió en el factor esperado para un dieléctrico de εr ≈ 2,5 que llena el espacio.';
  nb.analysis = {
    q1: 'La constante de tiempo depende solo del producto RC: cambiar R de 100 a 56 kΩ redujo τ en la misma proporción; la tensión de la fuente solo cambia la escala vertical.',
    q2: 'La tolerancia del electrolítico (±10 %) fue la mayor fuente de diferencia entre τ y R·C nominal; el muestreo del osciloscopio aportó mucho menos.',
    q3: 'En las placas, el borde agrega unos pocos por ciento a ε₀A/d y la capacitancia parásita de los cables suma una fracción de picofaradio a cada lectura de carga.',
    q4: 'Con la batería conectada la tensión queda fija y la carga y la energía suben con la lámina; aislada, la carga queda fija y al sacar la lámina sube la tensión y la energía la pone quien tira de la lámina.',
  };
  nb.closure = 'Fuente apagada, capacitor descargado con el conmutador y la llave antes de desarmar, batería desconectada, placas a tierra y multímetro apagado; sin incidentes.';
  return nb;
}
