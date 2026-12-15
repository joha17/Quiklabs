/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F22World } from '../../simulation/f22-world/types';
import { emptyF22Notebook, type F22Notebook } from './notebook';
import {
  expectedAngleRowF22, expectedCalcF22, expectedCurrentRowF22, expectedFieldRowF22, expectedLengthRowF22, expectedTorqueRowF22,
} from './expected-results';
import type { RouteIdsF22 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F22World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF22(w: F22World, ids: RouteIdsF22, nb: F22Notebook = emptyF22Notebook()): F22Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo depende la fuerza magnética sobre un conductor de la corriente, del largo dentro del campo, del campo y del ángulo, y qué torque recibe una espira?',
    prediction: 'F = I·L·B·sen θ: proporcional a I, a L y a B, máxima con el conductor perpendicular al campo y nula paralelo; invierte su sentido al invertir la corriente. Con 2 A, 3 cm y 0,20 T, F ≈ 0,012 N y la balanza cambia ≈ 1,2 g. La espira recibe τ = N·I·A·B·sen θ, máximo con su normal perpendicular a B.',
  };
  const rows: Record<keyof F22Notebook['instruments'], [string, string, string]> = {
    ammeter: [String(p.ammeter.res[1]), p.uB.currentA.toFixed(4), 'verified'],
    balance: [String(p.balance.resG), p.uB.massG.toFixed(4), 'verified'],
    tesla: [String(p.probe.res[0]), p.uB.fieldT.toFixed(4), 'pending'],
    fsensor: [String(p.fsensor.resN), p.uB.forceN.toExponential(2), 'pending'],
    ruler: [String(p.rulerResCm), p.uB.rulerCm.toFixed(3), 'verified'],
    stage: ['1', p.uB.angleDeg.toFixed(2), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F22Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.setup.rodL = calc(p.rod.L.toFixed(3));
  nb.setup.loopN = calc(String(p.loop.N));
  nb.setup.loopA = calc(p.loop.A.toFixed(4));
  nb.calib = { bId: idOr(w, ids.bGap), lId: idOr(w, ids.lCal) };
  nb.currentRows = nb.currentRows.map((row, i) => {
    const r = { ...row, iId: idOr(w, ids.curI[i]), mId: idOr(w, ids.curM[i]) };
    return { ...r, F: fmt(expectedCurrentRowF22(w, r).F, 5) };
  });
  nb.lengthRows = nb.lengthRows.map((row, i) => {
    const r = { ...row, lId: idOr(w, ids.lenL[i]), iId: idOr(w, ids.lenI[i]), mId: idOr(w, ids.lenM[i]) };
    const e = expectedLengthRowF22(w, r);
    return { ...r, L: fmt(e.L, 4), F: fmt(e.F, 5) };
  });
  nb.fieldRows = nb.fieldRows.map((row, i) => {
    const r = { ...row, bId: idOr(w, ids.fldB[i]), iId: idOr(w, ids.fldI[i]), mId: idOr(w, ids.fldM[i]) };
    return { ...r, F: fmt(expectedFieldRowF22(w, r).F, 5) };
  });
  nb.rodB = idOr(w, ids.rodB);
  nb.loopB = idOr(w, ids.loopB);
  nb.angleRows = nb.angleRows.map((row, i) => {
    const r = { ...row, aId: idOr(w, ids.rodA[i]), iId: idOr(w, ids.rodI[i]), fId: idOr(w, ids.rodF[i]) };
    const e = expectedAngleRowF22(w, nb, r);
    return { ...r, sin: fmt(e.sin, 4), Fpred: fmt(e.Fpred, 5) };
  });
  nb.torqueRows = nb.torqueRows.map((row, i) => {
    const r = { ...row, aId: idOr(w, ids.loopA[i]), iId: idOr(w, ids.loopI[i]), tId: idOr(w, ids.loopT[i]) };
    const e = expectedTorqueRowF22(w, nb, r);
    return { ...r, sin: fmt(e.sin, 4), tPred: fmt(e.tPred, 5) };
  });
  const c = expectedCalcF22(w, nb);
  nb.calc.kFI = calc(fmt(c.kFI, 5), fmt(c.uKFI * 1.05, 2));
  nb.calc.Bbal = calc(fmt(c.Bbal, 5), fmt(c.uBbal * 1.05, 2));
  nb.calc.kFL = calc(fmt(c.kFL, 5));
  nb.calc.kFB = calc(fmt(c.kFB, 5));
  nb.calc.kRod = calc(fmt(c.kRod, 5), fmt(c.uKRod * 1.05, 2));
  nb.calc.kLoop = calc(fmt(c.kLoop, 5), fmt(c.uKLoop * 1.05, 2));
  nb.mcq1 = 'flips';
  nb.mcq2 = 'normalPerp';
  nb.contrastText = 'La fuerza creció en proporción a la corriente, al largo del conductor y al campo medido con la sonda, y se invirtió al invertir la corriente. El campo que sale de la pendiente F/I dividida por el largo coincidió con el de la sonda dentro de la incertidumbre. En el electroimán la fuerza sobre la varilla siguió a sen θ (nula a 0°, máxima a 90°) y el torque sobre la espira siguió a N·I·A·B·sen θ.';
  nb.analysis = {
    q1: 'La balanza mide la reacción sobre los imanes: por la tercera ley es igual y opuesta a la fuerza sobre el conductor; por eso la lectura sube cuando el conductor es empujado hacia arriba.',
    q2: 'Lo más sensible fue la tara: debe hacerse sin corriente y de nuevo cada vez que cambian los imanes; el cero de la sonda debe hacerse fuera del campo.',
    q3: 'El mayor residual vino de la resolución de 0,01 g de la balanza frente a cambios de 0,3 a 1,2 g y del borde del campo en los extremos del conductor.',
    q4: 'F = I·L·B·sen θ supone un campo uniforme en todo el conductor: con placas más largas que los polos el largo efectivo deja de crecer.',
  };
  nb.closure = 'Salida de la fuente y electroimán apagados, perillas en cero, campo extinguido y espira fría antes de quitar los cables; sonda en su pinza; sin incidentes.';
  return nb;
}
