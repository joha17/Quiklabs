/** Corazón, sangre, coagulación, gases y ventilación. Unidades: mmHg, mL, s (mL/min donde se indica). */
import type { ModelState } from '../atlas-world/types';
import { clamp, defineModel, hill, num, opt, relax, setStage } from './define';

// ── Corazón y circulación ────────────────────────────────────────────────────────────────────────────────────────────

/** Compartimentos en serie: AD, VD, arterias pulmonares, venas pulmonares, AI, VI, arterias y venas sistémicas. */
export const HEART_C = ['ra', 'rv', 'pa', 'pv', 'la', 'lv', 'ao', 'sv'] as const;
export interface HeartState extends ModelState {
  v: number[];
  /** Latidos acumulados (no se reinicia: la fase es su parte fraccionaria). */
  ph: number;
  /** Flujos instantáneos (mL/s) a la salida de cada compartimento. */
  q: number[];
  /** Volumen acumulado expulsado por el VI y vueltas completas de la sangre. */
  out: number;
  circ: number;
  strokeV: number;
  edv: number;
  esv: number;
  beatOut: number;
  pMax: number;
  pMin: number;
  sys: number;
  dia: number;
  /** Fracción de eyección del último latido completo (%). */
  ef: number;
  /** Volumen total con que empezó: la sangre no se crea ni se pierde. */
  v0: number;
}

const HEART = {
  /** Elastancias máxima y mínima (mmHg/mL) y volumen sin tensión (mL): AD, VD, AI, VI. */
  ra: [0.25, 0.15, 5], rv: [0.6, 0.045, 10], la: [0.28, 0.17, 5], lv: [2.4, 0.075, 10],
  /** Distensibilidades (mL/mmHg) de arterias y venas. */
  cPa: 4.3, cPv: 14, cAo: 1.45, cSv: 75,
  rSys: 1.08, rPul: 0.08, rValve: 0.012, rVen: 0.03, rPv: 0.03,
};

/** Activación normalizada de las cavidades en la fase del ciclo (0 = descarga del nodo sinusal). */
export function chamberActivation(phase: number, period: number, atrial: boolean): number {
  const time = (phase % 1) * period;
  const dur = atrial ? 0.12 * Math.sqrt(period / 0.8) + 0.02 : 0.34 * Math.sqrt(period / 0.8);
  const t0 = atrial ? 0.02 : 0.16;
  const x = (time - t0) / dur;
  return x > 0 && x < 1 ? Math.pow(Math.sin(Math.PI * Math.pow(x, atrial ? 1 : 1.25)), atrial ? 1 : 1.2) : 0;
}

export function heartPressures(s: Readonly<HeartState>): number[] {
  const period = 60 / num(s.p, 'heartRate', 70);
  const k = num(s.p, 'contractility', 1);
  const eA = chamberActivation(s.ph, period, true);
  const eV = chamberActivation(s.ph, period, false);
  const ch = (c: readonly number[], e: number, v: number, kk: number) => (c[1] + (c[0] * kk - c[1]) * e) * (v - c[2]);
  const [ra, rv, pa, pv, la, lv, ao, sv] = s.v;
  return [
    ch(HEART.ra, eA, ra, 1), ch(HEART.rv, eV, rv, k), pa / HEART.cPa, pv / HEART.cPv,
    ch(HEART.la, eA, la, 1), ch(HEART.lv, eV, lv, k), ao / HEART.cAo, sv / HEART.cSv,
  ];
}

export const heart = defineModel<HeartState>({
  id: 'heart', unit: 's', loops: true,
  init: (p) => {
    const k = num(p, 'bloodVolume', 1);
    const v = [38, 118, 62, 120, 42, 120, 132, 590 + 1200 * (k - 1)];
    return { v, ph: 0.6, q: v.map(() => 0), out: 0, circ: 0, strokeV: 70, edv: 120, esv: 50, beatOut: 0, pMax: 0, pMin: 200, sys: 118, dia: 76, ef: 58, v0: v.reduce((a, b) => a + b, 0) };
  },
  step(s, dt) {
    const scale = num(s.p, 'timeScale', 0.4);
    const n = Math.max(8, Math.ceil((dt * scale) / 0.0005));
    const h = (dt * scale) / n;
    const hr = num(s.p, 'heartRate', 70);
    const r = num(s.p, 'vesselRadius', 1);
    const rs = HEART.rSys / Math.pow(r, 4);
    const R = [HEART.rValve, HEART.rValve, HEART.rPul, HEART.rPv, HEART.rValve, HEART.rValve, rs, HEART.rVen];
    for (let i = 0; i < n; i++) {
      const P = heartPressures(s);
      const b0 = Math.floor(s.ph);
      s.ph += (h * hr) / 60;
      for (let c = 0; c < 8; c++) {
        const valve = c === 0 || c === 1 || c === 4 || c === 5;
        const dP = P[c] - P[(c + 1) % 8];
        s.q[c] = valve && dP < 0 ? 0 : dP / R[c];
      }
      for (let c = 0; c < 8; c++) s.v[c] += h * (s.q[(c + 7) % 8] - s.q[c]);
      s.out += h * s.q[5];
      s.beatOut += h * s.q[5];
      s.circ += (h * s.q[6]) / 1100;
      s.edv = Math.max(s.edv, s.v[5]);
      s.esv = Math.min(s.esv, s.v[5]);
      s.pMax = Math.max(s.pMax, P[6]);
      s.pMin = Math.min(s.pMin, P[6]);
      if (Math.floor(s.ph) !== b0) {
        s.strokeV = s.beatOut;
        s.ef = (100 * s.strokeV) / Math.max(1, s.strokeV + s.esv);
        s.sys = s.pMax;
        s.dia = s.pMin;
        s.beatOut = 0;
        s.pMax = P[6];
        s.pMin = P[6];
        s.edv = s.v[5];
        s.esv = s.v[5];
      }
    }
    s.bt += dt * scale;
    const f = s.ph % 1;
    const time = f * (60 / hr);
    if (s.p.mode === 'conduction') setStage(s, time < 0.03 ? 0 : time < 0.08 ? 1 : time < 0.15 ? 2 : time < 0.18 ? 3 : time < 0.26 ? 4 : time < 0.55 ? 5 : 6);
    else if (s.p.mode === 'circuit') setStage(s, Math.floor((s.circ * 8) % 8));
    else {
      const eV = chamberActivation(s.ph, 60 / hr, false);
      const P = heartPressures(s);
      setStage(s, s.q[5] > 5 ? 2 : eV > 0.02 ? (P[5] > P[4] && f < 0.5 && s.stage !== 2 && s.stage !== 3 ? 1 : 3) : time < 0.16 ? 0 : 4);
    }
  },
  observe(s) {
    const P = heartPressures(s);
    const hr = num(s.p, 'heartRate', 70);
    return { heartRateObs: hr, strokeVolume: s.strokeV, cardiacOutput: (hr * s.strokeV) / 1000, lvVolume: s.v[5], lvPressure: P[5], aorticPressure: P[6], systolic: s.sys, diastolic: s.dia, systemicFlow: s.q[6] * 0.06, ejection: s.ef };
  },
  validate(s) {
    const total = s.v.reduce((a, b) => a + b, 0);
    const out: string[] = [];
    if (Math.abs(total - s.v0) > 1e-3) out.push('BLOOD_VOLUME');
    if (s.v.some((x) => x < 0)) out.push('NEGATIVE_VOLUME');
    return out;
  },
});

// ── Sangre: elementos, viscosidad y hematopoyesis ────────────────────────────────────────────────────────────────────

export interface BloodState extends ModelState { flow: number; epo: number; ht: number; made: number; retic: number }

/** Viscosidad relativa al plasma como polinomio del hematocrito (índice didáctico). */
export const bloodViscosity = (ht: number) => 1 + 2.5 * ht + 7.35 * ht * ht;

export const blood = defineModel<BloodState>({
  id: 'blood', unit: 'd', loops: true,
  init: (p) => ({ flow: 0, epo: 1, ht: num(p, 'hematocrit', 45), made: 0, retic: 1 }),
  step(s, dt) {
    s.bt += dt * 0.5;
    const r = num(s.p, 'vesselRadius', 1);
    const target = num(s.p, 'hematocrit', 45);
    s.ht = relax(s.ht, target, 1.5, dt);
    const q = (Math.pow(r, 4) * bloodViscosity(0.45)) / bloodViscosity(s.ht / 100);
    s.flow += dt * clamp(q / (r * r), 0, 3) * 0.35;
    // La eritropoyetina sube cuando el riñón recibe menos O2 (hematocrito × flujo relativo).
    s.epo = relax(s.epo, clamp(Math.exp(2.2 * (1 - s.ht / 45)), 0.2, 6), 2, dt);
    s.retic = relax(s.retic, s.epo, 3, dt);
    const before = Math.floor(s.made);
    s.made += dt * 0.35 * s.retic;
    if (Math.floor(s.made) !== before) s.ev++;
    setStage(s, Math.floor(s.t / 6) % 5);
  },
  observe(s) {
    const r = num(s.p, 'vesselRadius', 1);
    const visc = bloodViscosity(s.ht / 100);
    return { hematocritObs: s.ht, viscosity: visc, resistanceRel: visc / bloodViscosity(0.45) / Math.pow(r, 4), flowRel: (Math.pow(r, 4) * bloodViscosity(0.45)) / visc, epo: s.epo, reticulocytes: s.retic };
  },
});

// ── Hemostasia ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface CoagState extends ModelState { constrict: number; plug: number; thrombin: number; fibrin: number; lysis: number; bleed: number; lost: number }

export const coagulation = defineModel<CoagState>({
  id: 'coagulation', unit: 'min',
  init: () => ({ constrict: 0, plug: 0, thrombin: 0, fibrin: 0, lysis: 0, bleed: 1, lost: 0 }),
  step(s, dt) {
    // El primer cuarto de hora va despacio; la disolución del coágulo, comprimida.
    const h = dt * (s.bt < 12 ? 0.35 : 60);
    s.bt += h;
    const plate = num(s.p, 'platelets', 1);
    const fac = num(s.p, 'clotFactors', 1);
    const lesion = num(s.p, 'lesion', 0.6);
    const k = Math.min(h, 2);
    s.constrict = relax(s.constrict, s.bt < 25 ? 0.55 : 0, 0.6, k);
    s.plug += k * 0.9 * plate * (0.15 + s.plug + s.thrombin) * (1 - s.plug) * (1 - s.lysis);
    s.thrombin += k * (0.8 * fac * s.plug * (0.05 + s.thrombin) * (1 - s.thrombin) - (s.bt > 12 ? 0.05 : 0.01) * s.thrombin);
    s.fibrin += k * 0.9 * s.thrombin * (1 - s.fibrin) * (1 - s.lysis);
    if (s.bt > 700) s.lysis = clamp(s.lysis + h / 4000);
    s.plug = clamp(s.plug);
    s.thrombin = clamp(s.thrombin);
    s.fibrin = clamp(s.fibrin);
    const seal = clamp(0.75 * s.plug + 0.6 * s.fibrin);
    s.bleed = lesion * (1 - 0.5 * s.constrict) * (1 - seal) * (s.lysis > 0.3 ? 0 : 1);
    s.lost += k * s.bleed;
    setStage(s, s.lysis > 0.02 ? 5 : s.bt > 12 ? 4 : s.fibrin > 0.12 ? 3 : s.plug > 0.12 ? 2 : s.constrict > 0.08 ? 1 : 0);
    if (s.lysis >= 1) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ bleeding: s.bleed, plugIndex: s.plug * (1 - s.lysis), thrombinIndex: s.thrombin, fibrinIndex: s.fibrin * (1 - s.lysis), vasoconstriction: s.constrict }),
});

// ── Cadena del O2 y del CO2 ──────────────────────────────────────────────────────────────────────────────────────────

/** mL de O2 por mmHg y mL de sangre; Hb en g/mL; mL de O2 por g de Hb. */
export const O2 = { alpha: 0.00003, hb: 0.15, hufner: 1.34, p50: 26.8, n: 2.7, PB: 760, PH2O: 47, FiO2: 0.21 };
export const hbSaturation = (p: number) => hill(p, O2.p50, O2.n);
/** Contenido de O2 (mL/mL de sangre) = unido a Hb + disuelto. */
export const o2Content = (p: number, hb = O2.hb) => O2.hufner * hb * hbSaturation(p) + O2.alpha * p;
/** Presión parcial que corresponde a un contenido (bisección; la curva es monótona). */
export function po2FromContent(c: number, hb = O2.hb): number {
  let lo = 0;
  let hi = 700;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (o2Content(m, hb) < c) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

const VOL = { alv: 2400, cap: 90, art: 900, sys: 300, ven: 3000, tissueBeta: 5.5 };
export interface O2State extends ModelState {
  u: number;
  /** Inventario de O2 (mL): alvéolos, capilar pulmonar, arterias, capilar sistémico, venas y tejido. Nada se cuenta dos veces. */
  o2: number[];
  o2In: number; o2Used: number; o2Init: number;
  /** CO2 (mL): tejido, sangre venosa, sangre arterial y alvéolos. */
  co2: number[];
  co2Made: number; co2Out: number; co2Init: number;
  flow: number; breath: number; ja: number; use: number;
}
const CO2 = { slope: 0.0048, base: 0.29, tissueBeta: 60 };
const co2Content = (p: number) => CO2.base + CO2.slope * p;
const pco2 = (c: number) => Math.max(0, (c - CO2.base) / CO2.slope);

export function o2Pressures(s: Readonly<O2State>): number[] {
  const [a, c, r, y, v, t] = s.o2;
  return [(a / VOL.alv) * (O2.PB - O2.PH2O), po2FromContent(c / VOL.cap), po2FromContent(r / VOL.art), po2FromContent(y / VOL.sys), po2FromContent(v / VOL.ven), t / VOL.tissueBeta];
}

const RANGES: Record<string, [number, number]> = { full: [0, 12], alveolar: [2, 7], transport: [4, 12], internal: [7, 11] };

export const o2chain = defineModel<O2State>({
  id: 'o2chain', unit: 's', loops: true,
  init: (p) => {
    const P = [101, 95, 94, 40, 40, 19];
    const o2 = [(P[0] / 713) * VOL.alv, o2Content(P[1]) * VOL.cap, o2Content(P[2]) * VOL.art, o2Content(P[3]) * VOL.sys, o2Content(P[4]) * VOL.ven, P[5] * VOL.tissueBeta];
    const co2 = [47 * CO2.tissueBeta, co2Content(46) * 3300, co2Content(40) * 990, (40 / 713) * VOL.alv];
    const [lo] = RANGES[opt(p, 'mode', 'full')];
    return { u: lo, stage: lo, o2, o2In: 0, o2Used: 0, o2Init: o2.reduce((a, b) => a + b, 0), co2, co2Made: 0, co2Out: 0, co2Init: co2.reduce((a, b) => a + b, 0), flow: 0, breath: 0, ja: 250, use: 250 };
  },
  step(s, dt) {
    const f = num(s.p, 'breathRate', 12);
    const vt = num(s.p, 'tidalVolume', 500);
    const perf = num(s.p, 'perfusion', 1);
    const thick = num(s.p, 'barrier', 1);
    const demand = num(s.p, 'demand', 1);
    const scale = 2;
    const n = 20;
    const h = (dt * scale) / n;
    const Q = (5000 * perf) / 60;
    // Volúmenes de gas en condiciones STPD: 1 L de aire alveolar (37 °C, húmedo) equivale a 713/863 = 0,83 L secos. Se
    // inspira algo más de lo que se espira, porque se consume más O2 del que se produce de CO2.
    const VA = (0.83 * f * Math.max(0, vt - 150)) / 60;
    for (let i = 0; i < n; i++) {
      const P = o2Pressures(s);
      const fa = s.o2[0] / VOL.alv;
      const ja = (0.36 / thick) * (P[0] - P[1]);
      const c = [s.o2[1] / VOL.cap, s.o2[2] / VOL.art, s.o2[3] / VOL.sys, s.o2[4] / VOL.ven];
      const jt = 0.2 * Math.sqrt(perf) * (P[3] - P[5]);
      const use = ((250 * demand) / 60) * ((1.07 * P[5]) / (P[5] + 1.5));
      const vent = VA * (O2.FiO2 - fa) + O2.FiO2 * 0.2 * use;
      s.o2[0] += h * (vent - ja);
      s.o2[1] += h * (ja + Q * (c[3] - c[0]));
      s.o2[2] += h * Q * (c[0] - c[1]);
      s.o2[3] += h * (Q * (c[1] - c[2]) - jt);
      s.o2[4] += h * Q * (c[2] - c[3]);
      s.o2[5] += h * (jt - use);
      s.o2In += h * vent;
      s.o2Used += h * use;
      s.ja = ja * 60;
      s.use = use * 60;
      // CO2: producción 0,8 × consumo; difunde ~20 veces mejor que el O2 y viaja sobre todo como bicarbonato.
      const [ct, cv, ca, cA] = s.co2;
      const made = 0.8 * use;
      const pv = pco2(cv / 3300);
      const pA = (cA / VOL.alv) * 713;
      const out1 = 0.55 * (ct / CO2.tissueBeta - (pv + pco2(ca / 990)) / 2);
      // La sangre sale del pulmón casi en equilibrio con el alvéolo, aun con la barrera engrosada.
      const toA = Q * (cv / 3300 - co2Content(pA)) * (1 - Math.exp(-6 / thick));
      s.co2[0] += h * (made - out1);
      s.co2[1] += h * (out1 + Q * (ca / 990 - cv / 3300));
      s.co2[2] += h * (Q * (cv / 3300 - ca / 990) - toA);
      s.co2[3] += h * (toA - VA * (cA / VOL.alv));
      s.co2Made += h * made;
      s.co2Out += h * VA * (cA / VOL.alv);
    }
    s.bt += dt * scale;
    s.flow += dt * 0.35 * perf;
    s.breath += (dt * f) / 60 * 1.6;
    const [lo, hi] = RANGES[opt(s.p, 'mode', 'full')];
    s.u += dt * 0.22 * (s.u < 3 ? Math.sqrt((f * vt) / 6000) : Math.sqrt(perf));
    if (s.u >= hi) s.u = lo;
    setStage(s, Math.floor(s.u));
  },
  observe(s) {
    const P = o2Pressures(s);
    const f = num(s.p, 'breathRate', 12);
    const vt = num(s.p, 'tidalVolume', 500);
    const cv = pco2(s.co2[1] / 3300);
    return {
      minuteVent: (f * vt) / 1000, alveolarVent: (f * Math.max(0, vt - 150)) / 1000, pAO2: P[0], paO2: P[2], pvO2: P[4], ptO2: P[5], pvCO2: cv, paCO2: pco2(s.co2[2] / 990),
      satArterial: 100 * hbSaturation(P[2]), satVenous: 100 * hbSaturation(P[4]), o2ContentA: 100 * o2Content(P[2]), o2Dissolved: 100 * O2.alpha * P[2],
      o2Transfer: s.ja, o2Use: s.use, atpSupply: s.use / (250 * num(s.p, 'demand', 1)),
    };
  },
  validate(s) {
    const out: string[] = [];
    if (Math.abs(s.o2.reduce((a, b) => a + b, 0) - (s.o2Init + s.o2In - s.o2Used)) > 1e-6) out.push('O2_BALANCE');
    if (Math.abs(s.co2.reduce((a, b) => a + b, 0) - (s.co2Init + s.co2Made - s.co2Out)) > 1e-6) out.push('CO2_BALANCE');
    if (s.o2.some((x) => x < 0) || s.co2.some((x) => x < 0)) out.push('NEGATIVE_GAS');
    return out;
  },
});

// ── Mecánica ventilatoria ────────────────────────────────────────────────────────────────────────────────────────────

export interface VentState extends ModelState { vol: number; ph: number; flow: number; pal: number; ppl: number; top: number; bottom: number; vt: number; pmus: number }

export const ventilation = defineModel<VentState>({
  id: 'ventilation', unit: 's', loops: true,
  init: () => ({ vol: 0, ph: 0, flow: 0, pal: 0, ppl: -5, top: 0, bottom: 0, vt: 500, pmus: 0 }),
  step(s, dt) {
    const f = num(s.p, 'breathRate', 12);
    const effort = num(s.p, 'effort', 5.5);
    // Distensibilidad pulmón + tórax ≈ 100 mL/cmH2O; la del pulmón solo ≈ 200. Resistencia en cmH2O·s/mL.
    const C = 100 * num(s.p, 'compliance', 1);
    const CL = 200 * num(s.p, 'compliance', 1);
    const R = 0.002 * num(s.p, 'airwayResistance', 1);
    const n = 25;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const c0 = Math.floor(s.ph);
      s.ph += (h * f) / 60;
      const x = s.ph % 1;
      s.pmus = effort * (x < 0.4 ? 0.5 - 0.5 * Math.cos((Math.PI * x) / 0.4) : Math.exp(-(x - 0.4) / 0.08));
      s.flow = (s.pmus - s.vol / C) / R;
      // Integración implícita del resorte: estable aunque R·C sea pequeño.
      s.vol = (s.vol + (h * s.pmus) / R) / (1 + h / (R * C));
      s.top = Math.max(s.top, s.vol);
      s.bottom = Math.min(s.bottom, s.vol);
      if (Math.floor(s.ph) !== c0) {
        s.vt = s.top - s.bottom;
        s.top = s.vol;
        s.bottom = s.vol;
      }
    }
    s.pal = -(s.pmus - s.vol / C);
    s.ppl = -5 - s.vol / CL + s.pal;
    s.bt += dt;
    const x = s.ph % 1;
    setStage(s, x < 0.05 ? 0 : x < 0.42 ? 1 : x < 0.8 ? 2 : 3);
  },
  observe(s) {
    const f = num(s.p, 'breathRate', 12);
    return { lungVolume: 2400 + s.vol, tidalVolumeObs: s.vt, minuteVent: (f * s.vt) / 1000, alveolarVent: (f * Math.max(0, s.vt - 150)) / 1000, alveolarPressure: s.pal, pleuralPressure: s.ppl, airFlow: s.flow / 1000 };
  },
});

// ── Ejercicio: integración de sistemas ───────────────────────────────────────────────────────────────────────────────

export interface ExerciseState extends ModelState { i: number; hr: number; ve: number; o2: number; atp: number; lac: number; temp: number; force: number; water: number; ph: number; breath: number; fuel: number }

export const exercise = defineModel<ExerciseState>({
  id: 'exercise', unit: 'min',
  init: () => ({ i: 0, hr: 70, ve: 6, o2: 0.25, atp: 1, lac: 1, temp: 37, force: 0, water: 0, ph: 0, breath: 0, fuel: 1 }),
  step(s, dt) {
    const h = dt * 0.4;
    s.bt += h;
    const goal = s.bt < 1.5 ? 0 : s.bt > 16 ? 0 : num(s.p, 'intensity', 0.6);
    const cap = num(s.p, 'o2Delivery', 1);
    const fuel = num(s.p, 'fuel', 1);
    s.i = relax(s.i, goal, 0.3, h);
    s.hr = relax(s.hr, 70 + 120 * s.i, 0.6, h);
    s.ve = relax(s.ve, 6 + 95 * Math.pow(s.i, 1.5), 0.9, h);
    const need = 0.25 + 3 * s.i;
    const max = 0.25 + 2.6 * cap;
    s.o2 = relax(s.o2, Math.min(need, max), 0.8, h);
    const aerobic = s.o2 / need;
    const anaerobic = clamp(1 - aerobic) * 0.6 * fuel;
    s.fuel = clamp(s.fuel - h * 0.012 * s.i * (1.6 - fuel * 0.8));
    s.atp = relax(s.atp, clamp(aerobic * (0.4 + 0.6 * hill(s.fuel, 0.1, 2)) + anaerobic, 0, 1), 0.3, h);
    s.lac = Math.max(1, s.lac + h * (6 * anaerobic * s.i + 1.6 * Math.max(0, s.i - 0.65) - 0.09 * (s.lac - 1)));
    s.temp += h * (0.09 * s.i - 0.11 * (s.temp - 37));
    s.water += h * (0.0005 + 0.02 * Math.max(0, s.temp - 37.1));
    s.force = s.i * clamp(s.atp - 0.02 * (s.lac - 1));
    s.ph += (dt * s.hr) / 60;
    s.breath += dt * (0.2 + 0.4 * s.i);
    setStage(s, s.bt < 1.5 ? 0 : s.bt < 3.2 ? 1 : s.bt < 8 ? 2 : s.bt < 16 ? 3 : 4);
    if (s.bt > 24) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ heartRateObs: s.hr, minuteVent: s.ve, o2Uptake: s.o2, atpSupply: s.atp, forceRel: s.force, lactate: s.lac, coreTemp: s.temp, sweatLoss: s.water }),
});
