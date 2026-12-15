/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F21World } from '../../simulation/f21-world/types';
import { emptyF21Notebook, type F21Notebook } from './notebook';
import {
  expectedAxialF21, expectedCalcF21, expectedCoilIF21, expectedCoilNF21, expectedEarthF21, expectedMapF21, expectedSuperF21,
} from './expected-results';
import type { RouteIdsF21 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const fx = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F21World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF21(w: F21World, ids: RouteIdsF21, nb: F21Notebook = emptyF21Notebook()): F21Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo se suman el campo terrestre, el de un imán y el de una bobina cuadrada, y cómo depende este último de I y de N?',
    prediction: 'El campo total es la suma vectorial; el del imán cae como 1/r³ lejos de él (1/8 al duplicar r en el eje). En el centro de la bobina B = 2√2·μ₀NI/(πa): 56,6 µT con 10 vueltas y 1 A, proporcional a I y a N, y cambia de signo al invertir la corriente.',
  };
  const s12 = Math.sqrt(12);
  const rows: Record<keyof F21Notebook['instruments'], [string, string, string]> = {
    tesla: [String(p.tesla.res[0]), Math.hypot(p.tesla.res[0] / s12, p.uB.fieldUT).toFixed(3), 'pending'],
    compass: [String(p.needle.resDeg), p.uB.deg.toFixed(2), 'verified'],
    dip: [String(p.needle.resDeg), p.uB.deg.toFixed(2), 'hypothetical'],
    ammeter: [String(p.ammeterRes), p.uB.amp.toFixed(4), 'verified'],
    thermo: [String(p.thermoRes), p.uB.tempC.toFixed(2), 'pending'],
    grid: ['0.1', p.uB.posCm.toFixed(3), 'verified'],
  };
  for (const [k, [res, u, st]] of Object.entries(rows)) nb.instruments[k as keyof F21Notebook['instruments']] = { resolution: res, uncertainty: u, status: st };
  nb.setup.a = calc(p.coil.a.toFixed(3));
  nb.earth = { ...nb.earth, hId: idOr(w, ids.heading), dId: idOr(w, ids.dip), bxId: idOr(w, ids.ex), byId: idOr(w, ids.ey), bzId: idOr(w, ids.ez) };
  const ee = expectedEarthF21(w, nb);
  nb.earth = { ...nb.earth, bh: fmt(ee.bh, 5), incl: fx(ee.incl, 2), bTotal: fmt(ee.bTotal, 5), decl: fx(ee.decl, 1) };
  nb.mapRows = nb.mapRows.map((row, i) => {
    const r = { ...row, bxId: idOr(w, ids.mapX[i]), byId: idOr(w, ids.mapY[i]) };
    const e = expectedMapF21(w, r);
    return { ...r, mag: fmt(e.mag, 5), ang: fx(e.ang, 2) };
  });
  nb.axial = { ...nb.axial, aId: idOr(w, ids.axA), bId: idOr(w, ids.axB) };
  const ea = expectedAxialF21(w, nb);
  nb.axial = { ...nb.axial, r1: fx(ea.r1, 1), r2: fx(ea.r2, 1), ratio: fmt(ea.ratio, 4) };
  nb.superRows = nb.superRows.map((row, i) => {
    const r = { ...row, hId: idOr(w, ids.supH[i]), bId: idOr(w, ids.supB[i]) };
    const e = expectedSuperF21(w, nb, r);
    return { ...r, bComp: fmt(e.bComp, 4), bHall: fmt(e.bHall, 5) };
  });
  nb.coilIRows = nb.coilIRows.map((row, i) => ({ ...row, iId: idOr(w, ids.iI[i]), bId: idOr(w, ids.iB[i]), tId: idOr(w, ids.iT[i]) }));
  nb.coilIRows = nb.coilIRows.map((row) => ({ ...row, bCoil: fx(expectedCoilIF21(w, nb, row).bCoil, 2) }));
  nb.coilNRows = nb.coilNRows.map((row, i) => {
    const r = { ...row, nId: idOr(w, ids.nN[i]), iId: idOr(w, ids.nI[i]), bId: idOr(w, ids.nB[i]) };
    return { ...r, bCoil: fx(expectedCoilNF21(w, nb, r).bCoil, 2) };
  });
  const c = expectedCalcF21(w, nb);
  nb.calc.bh = calc(fmt(c.bh, 5), fmt(c.uBh, 2));
  nb.calc.incl = calc(fx(c.incl, 2));
  nb.calc.m = calc(fmt(c.m, 4), fmt(c.uM, 2));
  nb.calc.ratio = calc(fmt(c.ratio, 4));
  nb.calc.kI = calc(fmt(c.kI, 5), fmt(c.uKI, 2));
  nb.calc.b0 = calc(fmt(c.b0, 4));
  nb.calc.kN = calc(fmt(c.kN, 5), fmt(c.uKN, 2));
  nb.calc.kTheory = calc(fmt(c.kTheory, 5));
  nb.mcq1 = 'torque';
  nb.mcq2 = 'coilSign';
  nb.contrastText = 'Las tres componentes terrestres dieron un Bh coherente con el rumbo de la brújula y la inclinación del inclinómetro. El mapa del imán siguió la forma del dipolo y en su eje la razón B(r)/B(2r) quedó cerca de 8 tras restar la componente terrestre. El campo deducido del desvío de la brújula coincidió con el de la sonda en el mismo punto. En la bobina, B fue lineal en I y en N, la pendiente coincidió con 2√2·μ₀N/(πa) y al invertir la corriente solo cambió de signo la contribución de la bobina.';
  nb.analysis = {
    q1: 'Al duplicar la corriente o las vueltas, el campo de la bobina se duplicó, como predice B = 2√2·μ₀NI/(πa); al duplicar la distancia en el eje del imán, el campo cayó a 1/8.',
    q2: 'La mayor diferencia entre el ideal y el ensayo fue la componente terrestre a lo largo del eje de la sonda, que hay que restar con la lectura a I = 0.',
    q3: 'El modelo de dipolo puntual solo vale a más de unos 2,5 largos del imán; la fórmula del centro de la bobina, solo en el centro y con espiras delgadas.',
    q4: 'Se podría comprobar con la brújula en el centro de la bobina (tan θ = B_bobina/Bh) o con un marco de otro lado.',
    q5: 'Cada fila cita lecturas con su instante, instrumento y montaje (posición de la sonda, eje, vueltas y polaridad) en la cinta del intento.',
  };
  nb.closure = 'Fuente apagada y en cero antes de tocar los cables, alambre frío, imán guardado con su armadura, brújula en su lugar y teslámetro apagado; sin incidentes.';
  return nb;
}
