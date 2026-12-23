/** Homeostasis y señales hormonales: bucles de retroalimentación con cantidades explícitas o índices relativos. */
import type { ModelState } from '../atlas-world/types';
import { clamp, cohort, defineModel, flag, hill, num, opt, relax, setStage } from './define';

// ── Termorregulación ─────────────────────────────────────────────────────────────────────────────────────────────────

export interface ThermoState extends ModelState { tc: number; tsk: number; dil: number; sweat: number; shiver: number; u: number; prod: number; loss: number }

export const thermo = defineModel<ThermoState>({
  id: 'thermo', unit: 'min', loops: true,
  init: () => ({ tc: 37, tsk: 33.5, dil: 0.4, sweat: 0, shiver: 0, u: 0, prod: 90, loss: 90 }),
  step(s, dt) {
    const h = dt * 1.2;
    s.bt += h;
    const Ta = num(s.p, 'ambient', 24);
    const act = num(s.p, 'activity', 0);
    const e = s.tc - 37;
    s.dil = relax(s.dil, clamp(0.4 + 1.6 * e + 0.05 * (s.tsk - 33.5), 0.03, 1), 1, h);
    s.sweat = relax(s.sweat, clamp(1.4 * e + 0.06 * (s.tsk - 34.5)), 1.5, h);
    s.shiver = relax(s.shiver, clamp(-2.2 * e + 0.12 * (31.5 - s.tsk) * (s.tc < 37.05 ? 1 : 0)), 1.5, h);
    // Balance de calor (W) con 245 kJ/K de capacidad (≈ 70 kg × 3,5 kJ/kg·K).
    s.prod = 90 + 550 * act + 260 * s.shiver;
    const core = (12 + 70 * s.dil) * (s.tc - s.tsk);
    const dry = 9 * (s.tsk - Ta);
    const evap = 12 + 520 * s.sweat;
    s.loss = dry + evap;
    s.tsk += (h * 60 * (core - dry - evap)) / 35000;
    s.tc += (h * 60 * (s.prod - core)) / 210000;
    if (s.p.mode === 'loop') cohort(s, 0.2, dt, 5, true);
    else setStage(s, s.sweat > 0.12 || s.dil > 0.65 ? 1 : s.shiver > 0.1 || s.dil < 0.2 ? 2 : 0);
  },
  observe: (s) => ({ coreTemp: s.tc, skinTemp: s.tsk, skinFlow: 100 * s.dil, sweatRel: s.sweat, shivering: s.shiver, heatMade: s.prod, heatLost: s.loss }),
});

// ── Señal peptídica frente a esteroidea ──────────────────────────────────────────────────────────────────────────────

export interface HormoneState extends ModelState { u: number; blood: number; bound: number; second: number; mrna: number; effect: number; gland: number }

export const hormone = defineModel<HormoneState>({
  id: 'hormone', unit: 'min', loops: true,
  init: () => ({ u: 0, blood: 0.1, bound: 0, second: 0, mrna: 0, effect: 0, gland: 1 }),
  step(s, dt) {
    const steroid = opt(s.p, 'hormoneClass', 'peptide') === 'steroid';
    s.bt += dt * (steroid ? 12 : 2);
    const sec = num(s.p, 'secretion', 0.7);
    const fb = 1 - 0.6 * s.effect;
    s.gland = relax(s.gland, fb, 2, dt);
    s.blood = relax(s.blood, sec * s.gland * hill(s.u + (s.t > 5 ? 5 : 0), 0.4, 3), steroid ? 4 : 1.2, dt);
    s.bound = relax(s.bound, num(s.p, 'receptorSens', 1) * hill(s.blood, 0.3, 1.2), 0.6, dt);
    s.second = relax(s.second, steroid ? 0 : s.bound, 0.5, dt);
    s.mrna = relax(s.mrna, steroid ? s.bound : s.second * 0.25, 5, dt);
    s.effect = relax(s.effect, clamp(steroid ? s.mrna : 0.8 * s.second + 0.2 * s.mrna), steroid ? 5 : 1, dt);
    cohort(s, steroid ? 0.17 : 0.24, dt, 6, true);
  },
  observe: (s) => ({ hormoneRel: s.blood, receptorsBound: 100 * s.bound, secondMessenger: s.second, mrnaRel: s.mrna, targetResponse: 100 * s.effect }),
});

// ── Glucemia ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface GlucoseState extends ModelState { g: number; ins: number; glu: number; x: number; gut: number; gly: number; eaten: number; ph: number }
/** Volumen de distribución de la glucosa (dL). */
const VG = 130;

export const glucose = defineModel<GlucoseState>({
  id: 'glucose', unit: 'min', loops: true,
  init: () => ({ g: 90, ins: 10, glu: 1, x: 0, gut: 0, gly: 90, eaten: 0, ph: 0 }),
  act: { meal: (s) => { const m = num(s.p, 'meal', 60); s.gut += m; s.eaten += m; s.ev++; } },
  step(s, dt) {
    const h = dt * 4;
    s.bt += h;
    if (s.eaten === 0 && s.bt > 12) { const m = num(s.p, 'meal', 60); s.gut += m; s.eaten += m; s.ev++; }
    const beta = num(s.p, 'betaCell', 1);
    const sens = num(s.p, 'insulinSens', 1);
    const ra = s.gut / 38;
    s.gut -= h * ra;
    s.ins = relax(s.ins, 4 + beta * 110 * hill(s.g, 170, 4), 6, h);
    // Sin células β se pierde también el freno que la insulina ejerce sobre las células α.
    s.glu = relax(s.glu, 0.25 + 0.75 * clamp(1 - beta) + 1.5 / (1 + Math.pow(s.g / 88, 5)), 8, h);
    // La insulina que «cuenta» es la que los tejidos perciben; por debajo de la basal (10 µU/mL) el hígado se desfrena.
    const felt = sens * s.ins - 10;
    s.x = relax(s.x, felt > 0 ? felt / 60 : felt / 8, 18, h);
    const act = Math.max(-0.8, s.x);
    // El hígado aporta por dos vías: glucogenólisis, que gasta el glucógeno, y gluconeogénesis, que sostiene el ayuno.
    const signal = 0.16 * s.glu * clamp(1 - 0.9 * act, 0, 2);
    const fromGlycogen = 0.45 * signal * clamp(s.gly / 15);
    const liverOut = 0.55 * signal + fromGlycogen;
    const toStore = 0.32 * clamp(act, 0, 2) * hill(s.g, 110, 3);
    const brain = 0.085;
    const muscle = 0.075 * (s.g / 90) * (1 + (act > 0 ? 6 : 0.5) * act);
    const renal = 1.2 * Math.max(0, s.g - 180) / 1000;
    s.g += (h * 1000 * (ra + liverOut - toStore - brain - muscle - renal)) / 1000 / VG * 1000;
    s.g = Math.max(20, s.g);
    s.gly = clamp(s.gly + h * (toStore - fromGlycogen), 0, 130);
    s.ph += dt * (0.4 + s.ins / 60);
    setStage(s, s.stage !== 2 && s.stage !== 3 && s.gut > 6 && s.g < 125 && s.ins < 30 ? 1 : s.ins > 28 ? 2 : s.g > 102 ? 3 : s.eaten > 0 && s.glu > 0.93 ? 4 : s.stage === 0 ? 0 : 3);
  },
  observe: (s) => ({ glycemia: s.g, insulin: s.ins, glucagonRel: s.glu, glycogen: s.gly, gutGlucose: s.gut }),
});

// ── Ejes de tres niveles (tiroides y estrés) ─────────────────────────────────────────────────────────────────────────

export interface AxisState extends ModelState { a: number; b: number; c: number; fast: number; ph: number; u: number }

export const axis = defineModel<AxisState>({
  id: 'axis', unit: 'h', loops: true,
  init: () => ({ a: 1, b: 1, c: 1, fast: 0.1, ph: 0, u: 0 }),
  step(s, dt) {
    const stress = s.p.mode === 'stress';
    const h = dt * (stress ? 0.12 : 10);
    s.bt += h;
    const drive = stress ? 1 + 2.5 * num(s.p, 'stressor', 0.6) : num(s.p, 'coldDrive', 1);
    const gland = num(s.p, 'glandFunction', 1);
    const taus = stress ? [0.1, 0.2, 1.1] : [2, 6, 60];
    const fb = flag(s.p, 'feedback', true) ? 2 / (1 + Math.pow(s.c, stress ? 1.5 : 2)) : 1.6;
    s.a = relax(s.a, drive * fb, taus[0], h);
    s.b = relax(s.b, s.a * (flag(s.p, 'feedback', true) ? 2 / (1 + Math.pow(s.c, 2)) : 1.6), taus[1], h);
    s.c = relax(s.c, gland * Math.sqrt(s.b), taus[2], h);
    s.fast = relax(s.fast, stress ? num(s.p, 'stressor', 0.6) * (s.bt < 1.5 ? 1 : 0.35) : 0, 0.02, h);
    s.ph += dt * 0.5;
    cohort(s, 0.2, dt, 5, true);
  },
  observe(s): Record<string, number> {
    return s.p.mode === 'stress'
      ? { crh: s.a, acth: s.b, cortisol: s.c, adrenaline: s.fast }
      : { trh: s.a, tsh: s.b, t4: s.c, metabolicRate: 100 * (0.6 + 0.4 * s.c) };
  },
});

// ── Calcio ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface CalciumState extends ModelState { ca: number; pth: number; vitd: number; ct: number; bone: number; ph: number; fb: number; fg: number; fk: number }

export const calcium = defineModel<CalciumState>({
  id: 'calcium', unit: 'h', loops: true,
  init: () => ({ ca: 9.5, pth: 1, vitd: 1, ct: 0.2, bone: 0, ph: 0, fb: 0, fg: 0, fk: 0 }),
  step(s, dt) {
    const h = dt * 1.5;
    s.bt += h;
    const intake = num(s.p, 'calciumIntake', 1);
    s.pth = relax(s.pth, num(s.p, 'pthGland', 1) * 2.6 / (1 + Math.exp((s.ca - 9.16) * 4)) * 1.03 + 0.05, 0.3, h);
    s.vitd = relax(s.vitd, 0.3 + 0.7 * s.pth, 14, h);
    s.ct = relax(s.ct, clamp((s.ca - 9.3) * 0.9, 0, 2), 1, h);
    // Flujos en índice relativo: positivos hacia la sangre.
    s.fb = 0.5 * (s.pth - 1) - 0.18 * s.ct + 0.036;
    s.fg = 0.35 * intake * s.vitd;
    s.fk = -0.35 * Math.pow(s.ca / 9.5, 6) * (1.35 - 0.35 * clamp(s.pth, 0, 3));
    s.ca = Math.max(4, s.ca + h * 0.6 * (s.fb + s.fg + s.fk));
    s.bone -= h * s.fb;
    s.ph += dt * 0.45;
    setStage(s, s.ca < 9.2 ? 1 : s.ca > 9.95 ? 2 : 0);
  },
  observe: (s) => ({ calcemia: s.ca, pth: s.pth, calcitriol: s.vitd, calcitonin: s.ct, boneFlux: s.fb, gutFlux: s.fg, kidneyFlux: s.fk }),
});

// ── Agua, ADH y aldosterona ──────────────────────────────────────────────────────────────────────────────────────────

export interface WaterState extends ModelState { w: number; na: number; adh: number; aldo: number; urine: number; thirst: number; ph: number; w0: number; na0: number; wIn: number; wOut: number; drank: number }

export const water = defineModel<WaterState>({
  id: 'water', unit: 'h', loops: true,
  init: () => ({ w: 42, na: 42 * 287, adh: 0.4, aldo: 0.4, urine: 0.06, thirst: 0, ph: 0, w0: 42, na0: 42 * 287, wIn: 0, wOut: 0, drank: 0 }),
  act: { drink: (s) => { s.w += 0.5; s.wIn += 0.5; s.drank += 0.5; s.ev++; } },
  step(s, dt) {
    const h = dt * 0.25;
    s.bt += h;
    const osm = s.na / s.w;
    s.adh = relax(s.adh, num(s.p, 'adhResponse', 1) * clamp((osm - 280) / 16), 0.3, h);
    s.aldo = relax(s.aldo, clamp(0.4 + 0.9 * (42 - s.w)), 1.5, h);
    s.thirst = clamp((osm - 290) / 10);
    s.urine = 0.02 + 0.45 * Math.pow(1 - s.adh, 4);
    const sweat = num(s.p, 'sweatRate', 0.05);
    const drink = num(s.p, 'waterIntake', 0.1);
    const out = s.urine + sweat + 0.03;
    s.w += h * (drink - out);
    s.wIn += h * drink;
    s.wOut += h * out;
    const saltIn = 13 * num(s.p, 'saltIntake', 1);
    s.na += h * (saltIn - sweat * 60 - 13 * Math.pow(osm / 287, 8) * (1.4 - s.aldo));
    s.ph += dt * 0.45;
    setStage(s, osm > 291 ? 1 : osm < 283 ? 2 : 0);
  },
  observe: (s) => ({ osmolality: s.na / s.w, bodyWater: s.w, adh: s.adh, aldosterone: s.aldo, urineFlow: s.urine * 1000 / 60, thirst: 100 * s.thirst }),
  validate: (s) => (Math.abs(s.w - (s.w0 + s.wIn - s.wOut)) > 1e-6 ? ['WATER_BALANCE'] : []),
});
