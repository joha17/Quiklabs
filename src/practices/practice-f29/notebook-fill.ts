/**
 * Libreta completa y correcta a partir de las lecturas de un intento (importadas, no escritas): la usan las pruebas y
 * la demostración. No es una ayuda para el estudiante: la libreta real nunca se rellena sola.
 */
import type { F29World } from '../../simulation/f29-world/types';
import { emptyF29Notebook, type F29Notebook } from './notebook';
import { expectedCalcF29, expectedCritF29, expectedFresnelF29, expectedMirrorF29, expectedReflF29, expectedRefrF29 } from './expected-results';
import type { RouteIdsF29 } from './route';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toPrecision(d) : '');
const calc = (value: string, uncertainty = '', unit?: string) => ({ value, uncertainty, readingId: null, ...(unit ? { unit } : {}) });
const idOr = (w: F29World, id: string | undefined) => (id && w.readings[id] ? id : null);

export function fillNotebookF29(w: F29World, ids: RouteIdsF29, nb: F29Notebook = emptyF29Notebook()): F29Notebook {
  const p = w.params;
  nb.hypothesis = {
    question: '¿Cómo cambia la dirección de un rayo al reflejarse y al pasar del aire al vidrio, desde qué ángulo ya no sale del vidrio y dónde forma imagen un espejo cóncavo?',
    prediction: 'θr = θi respecto de la normal. Con n ≈ 1,50, a 30° el refractado va a ≈ 19,5° y el crítico vidrio → aire es ≈ 41,8°. Un cóncavo de f ≈ 15 cm con el objeto a 30 cm da la imagen a 30 cm, invertida e igual (m = −1). El convexo no forma imagen real.',
  };
  const s12 = Math.sqrt(12);
  nb.instruments = {
    disc: { resolution: String(p.disc.resDeg), uncertainty: p.uB.angleDeg.toFixed(3), status: 'verified' },
    detector: { resolution: String(p.detector.resHigh), uncertainty: (p.detector.resHigh / s12).toFixed(3), status: p.calibration.detector ?? 'hypothetical' },
    rail: { resolution: String(p.bench.resRuler), uncertainty: p.uB.rulerCm.toFixed(3), status: 'verified' },
    screen: { resolution: '0.5', uncertainty: p.uB.imageMm.toFixed(3), status: 'verified' },
  };
  nb.setup.lambda = calc(String(p.lamp.lambda.green));
  nb.setup.poleOff = calc(String(p.bench.poleOff));
  nb.reflRows = nb.reflRows.map((row, i) => {
    const r = { ...row, iId: idOr(w, ids.reflI[i]), rId: idOr(w, ids.reflR[i]) };
    const e = expectedReflF29(w, r);
    return { ...r, thetaI: fmt(e.thetaI, 4), thetaR: fmt(e.thetaR, 4) };
  });
  nb.refrRows = nb.refrRows.map((row, i) => {
    const r = { ...row, iId: idOr(w, ids.refrI[i]), tId: idOr(w, ids.refrT[i]) };
    const e = expectedRefrF29(w, r);
    return { ...r, thetaI: fmt(e.thetaI, 4), thetaT: fmt(e.thetaT, 4), n: fmt(e.n, 5) };
  });
  nb.critical = { ...nb.critical, cId: idOr(w, ids.crit) };
  const cr = expectedCritF29(w, nb.critical);
  nb.critical = { ...nb.critical, thetaC: fmt(cr.thetaC, 4), n: fmt(cr.n, 5) };
  nb.fresnel = { ...nb.fresnel, i0Id: idOr(w, ids.i0), irId: idOr(w, ids.ir), itId: idOr(w, ids.it) };
  const fr = expectedFresnelF29(w, nb.fresnel);
  nb.fresnel = { ...nb.fresnel, R: fmt(fr.R, 4), T: fmt(fr.T, 4) };
  nb.mirrorRows = nb.mirrorRows.map((row, i) => {
    const r = { ...row, oId: idOr(w, ids.railO[i]), mId: idOr(w, ids.railM[i]), sId: idOr(w, ids.railS[i]), hId: idOr(w, ids.img[i]) };
    const e = expectedMirrorF29(w, nb, r);
    return { ...r, dObj: fmt(e.dObj, 5), dImg: fmt(e.dImg, 5), f: fmt(e.f, 5), m: fmt(e.m, 4) };
  });
  const c = expectedCalcF29(w, nb);
  nb.calc.n = calc(fmt(c.n, 5), fmt(c.uN, 2));
  nb.calc.thetaC = calc(fmt(c.thetaC, 4), fmt(c.uThetaC, 2), '°');
  nb.calc.thetaCPred = calc(fmt(c.thetaCPred, 5), fmt(c.uThetaCPred, 2), '°');
  nb.calc.nFromC = calc(fmt(c.nFromC, 5));
  nb.calc.f = calc(fmt(c.f, 5), fmt(c.uF, 2), 'cm');
  nb.calc.R = calc(fmt(c.R, 5), '', 'cm');
  nb.calc.diConvex = calc(fmt(c.diConvex, 5), '', 'cm');
  nb.calc.loss = calc(fmt(c.loss, 3));
  nb.calc.devRefl = calc(fmt(c.devRefl, 3));
  nb.mcq1 = 'both';
  nb.mcq2 = 'virtual';
  nb.contrastText = 'Los tres pares del espejo plano dieron θr = θi dentro de medio grado. Con la cara plana hacia la fuente, sen θi / sen θt fue constante y dio n ≈ 1,50; con la cara curva, el refractado desapareció a ≈ 42°, y 1/sen θc coincidió con ese n. Por la cara plana a 40° se reflejó ≈ 5 % y R + T quedó por debajo de 1 por el reflejo en el arco y la absorción. El cóncavo dio la misma f en las tres distancias y la imagen invertida; el convexo no dio imagen en la pantalla.';
  nb.analysis = {
    q1: 'Al girar el disco aumenta θi y θt crece según n₁ sen θ₁ = n₂ sen θ₂; al acercar el objeto al foco del cóncavo la imagen se aleja y crece según 1/f = 1/d_o + 1/d_i.',
    q2: 'La mayor diferencia la dio la resolución del disco (0,5°) en los ángulos chicos y el centrado del bloque: un haz corrido del centro refracta también en el arco.',
    q3: 'Snell y el crítico valen para rayos finos centrados en el semicírculo y luz de una banda; la ecuación de espejos solo con diafragma pequeño (rayos paraxiales): con el grande aparece aberración.',
    q4: 'Medir n con otro filtro (dispersión) o con el ángulo crítico en lugar de Snell, y f con la imagen de un objeto lejano en lugar de tres pares d_o, d_i.',
    q5: 'Cada dato de la libreta está importado de una lectura con su id, tick, instrumento y montaje (giro, filtro, posiciones de los carros); la cinta de comandos reproduce cada lectura.',
  };
  nb.closure = 'Fuente y objeto luminoso apagados antes de cambiar piezas, fotómetro apagado, espejo y bloque en su bandeja y espejos esféricos en el estuche; sin incidentes.';
  return nb;
}
