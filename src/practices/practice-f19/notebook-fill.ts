/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import { COMP_IDS, type F19World } from '../../simulation/f19-world/types';
import { emptyF19Notebook, type CurveTable, type F19Notebook } from './notebook';
import { expectedCalcF19, expectedLampRowF19, expectedRowF19, tableCompF19 } from './expected-results';
import type { RouteIdsF19 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '') => ({ value, uncertainty, readingId: null });
const idOr = (w: F19World, id: string | undefined) => (id && w.readings[id] ? id : null);

function fillTable(w: F19World, t: CurveTable, ids: { v: string[]; i: string[] }): CurveTable {
  const rows = t.rows.map((row, k) => {
    const r = { ...row, vId: idOr(w, ids.v[k]), iId: idOr(w, ids.i[k]) };
    return { ...r, p: fmt(expectedRowF19(w, r).P, 5) };
  });
  const out = { ...t, rows };
  return { ...out, comp: tableCompF19(w, out) ?? '' };
}

export function fillNotebookF19(w: F19World, ids: RouteIdsF19, nb: F19Notebook = emptyF19Notebook()): F19Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo depende la corriente de la tensión en un resistor y en el filamento de una lámpara?',
    prediction: 'En un resistor de 100 Ω la corriente crece en proporción a la tensión: a 5,00 V, I = V/R = 0,0500 A y P = 0,250 W. En la lámpara la resistencia sube al calentarse el filamento, así que la curva I(V) se aplana: a 6 V, R ≈ 40 Ω, unas doce veces la resistencia en frío.',
  };
  const s12 = Math.sqrt(12);
  nb.instruments = {
    dmmV: { resolution: '0.01', uncertainty: (0.01 / s12).toFixed(4), status: 'pending' },
    dmmA: { resolution: '0.1', uncertainty: (0.1 / s12).toFixed(3), status: 'pending' },
    dmmOhm: { resolution: '0.1', uncertainty: (0.1 / s12).toFixed(3), status: 'pending' },
    supply: { resolution: String(p.supply.needleRes), uncertainty: p.uB.supplyV.toFixed(3), status: 'hypothetical' },
    thermo: { resolution: String(p.thermo.resC), uncertainty: p.uB.thermoC.toFixed(3), status: 'pending' },
  };
  nb.examine = {
    contId: idOr(w, ids.cont),
    busId: idOr(w, ids.bus),
    r0: Object.fromEntries(COMP_IDS.map((c) => [c, idOr(w, ids.r0[c])])) as F19Notebook['examine']['r0'],
  };
  nb.curve = fillTable(w, nb.curve, ids.curve);
  nb.second = fillTable(w, nb.second, ids.second);
  const c1 = tableCompF19(w, nb.curve);
  nb.setup.rNom = calc(c1 ? String(w.comps[c1].nominal) : '');
  nb.setup.tol = calc(c1 ? String(w.comps[c1].tolPct) : '');
  nb.lamp = nb.lamp.map((row, k) => {
    const r = { ...row, vId: idOr(w, ids.lamp.v[k]), iId: idOr(w, ids.lamp.i[k]) };
    const e = expectedLampRowF19(w, nb, r);
    return { ...r, r: fmt(e.R, 5), tFil: fmt(e.T, 4) };
  });
  nb.tempId = idOr(w, ids.temp);
  const c = expectedCalcF19(w, nb);
  nb.calc.rFit = calc(fmt(c.rFit, 5), fmt(c.uRFit, 2));
  nb.calc.rFit2 = calc(fmt(c.rFit2, 5), fmt(c.uRFit2, 2));
  nb.calc.dev = calc(Number.isFinite(c.dev) ? c.dev.toFixed(3) : '');
  nb.calc.pMax = calc(fmt(c.pMax, 4), fmt(c.uP, 2));
  nb.calc.rHot = calc(fmt(c.rHot, 5));
  nb.calc.tHot = calc(fmt(c.tHot, 4));
  nb.mcq1 = 'nonOhmic';
  nb.mcq2 = 'resistorPlusVoltmeter';
  nb.contrastText = 'Los dos resistores dieron rectas V–I que pasan cerca del origen, con pendientes iguales a la R medida con el óhmetro dentro de la incertidumbre y dentro de la tolerancia del rótulo. La lámpara no: su R creció de unos 3 Ω en frío a unos 40 Ω a 6 V porque el filamento se calienta, así que no es un conductor óhmico. El resistor de 100 Ω a 5 V se calentó unos 35 °C sin superar su potencia nominal.';
  nb.analysis = {
    q1: 'La temperatura del conductor controló el resultado: con el resistor casi constante la relación fue lineal; en el filamento la temperatura cambió la resistencia en un factor doce.',
    q2: 'La corriente fue la más sensible a la calibración y al cero: el amperímetro sin REL suma su cero a cada lectura y la recta deja de pasar por el origen.',
    q3: 'El mayor residual vino del calentamiento del resistor durante la serie (α de unos 2·10⁻⁴ 1/K) y de la resistencia de los cables y la derivación del amperímetro, que hacen que la aguja de la fuente marque más que la tensión del resistor.',
    q4: 'V = R·I con R constante deja de valer cuando el conductor se calienta (lámpara, o un resistor por encima de su potencia nominal) o cuando el instrumento carga el circuito (voltímetro de baja resistencia).',
  };
  nb.closure = 'Salida de la fuente apagada y tensión en cero antes de desarmar, componentes fríos al retirarlos, multímetros y termopar apagados; sin incidentes.';
  return nb;
}
