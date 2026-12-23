/** Piel, pelo, uñas, hueso, músculo, linfa, defensa, digestión y riñón. Índices relativos donde no hay calibración. */
import type { ModelState } from '../atlas-world/types';
import { clamp, cohort, defineModel, flag, hill, lerp, num, opt, relax, setStage } from './define';

// ── Recorrido anatómico (etapas que resaltan estructuras) ────────────────────────────────────────────────────────────

export interface TourState extends ModelState { u: number }
export const tour = defineModel<TourState>({
  id: 'tour', unit: 'ev',
  init: () => ({ u: 0 }),
  step(s, dt) {
    s.bt += dt;
    cohort(s, 1 / num(s.p, 'dwell', 5), dt, num(s.p, 'stops', 5), false);
  },
  observe: (s) => ({ stop: s.stage + 1 }),
});

// ── Renovación de la epidermis ───────────────────────────────────────────────────────────────────────────────────────

export interface EpidermisState extends ModelState { u: number; rise: number; mitoses: number; melanin: number; thick: number }
export const epidermis = defineModel<EpidermisState>({
  id: 'epidermis', unit: 'd', loops: true,
  init: () => ({ u: 0, rise: 0, mitoses: 0, melanin: 0.3, thick: 1 }),
  step(s, dt) {
    const r = num(s.p, 'renewal', 1);
    // Tránsito de basal a descamación de ~28 días a ritmo 1; la cohorte marcada recorre los seis estratos.
    s.bt += dt * 1.2;
    s.rise += dt * 1.2 * r / 28;
    const m0 = Math.floor(s.mitoses);
    s.mitoses += dt * 0.5 * r;
    if (Math.floor(s.mitoses) !== m0) s.ev++;
    s.melanin = relax(s.melanin, 0.15 + 0.85 * num(s.p, 'uv', 0.2), 6, dt);
    s.thick = relax(s.thick, 0.7 + 0.3 * r, 8, dt);
    cohort(s, (1.2 * r * 6) / 28, dt, 6, true);
  },
  observe: (s) => ({ mitoses: Math.floor(s.mitoses), melaninRel: s.melanin, transit: 28 / num(s.p, 'renewal', 1) }),
});

// ── Herida ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface WoundState extends ModelState { clot: number; infl: number; epi: number; matrix: number; vessels: number; mature: number; area: number }
export const wound = defineModel<WoundState>({
  id: 'wound', unit: 'd',
  init: () => ({ clot: 0, infl: 0, epi: 0, matrix: 0, vessels: 0, mature: 0, area: 1 }),
  step(s, dt) {
    const h = dt * (0.25 + s.bt * 0.05);
    s.bt += h;
    const d = opt(s.p, 'woundDepth', 'deep') === 'deep' ? 1 : 0.3;
    const perf = num(s.p, 'tissuePerfusion', 1);
    const nut = num(s.p, 'nutrients', 1);
    const supply = hill(perf, 0.35, 2) * 1.12 * (0.45 + 0.55 * nut);
    s.clot = s.bt < 3 ? relax(s.clot, 1, 0.12, h) : relax(s.clot, 0, 4, h);
    s.infl = relax(s.infl, s.bt < 2 + d ? 1 : (1 - s.epi) * 0.25 * (2 - perf), s.bt < 2 ? 0.7 : 2.5, h);
    s.vessels += h * 0.22 * supply * (s.matrix < 0.95 ? 1 : -0.35) * (s.infl > 0.05 || s.vessels > 0.1 ? 1 : 0) * (1 - s.vessels) * (s.bt > 1.5 ? 1 : 0);
    s.vessels = clamp(s.vessels - (s.mature > 0.1 ? h * 0.02 * s.vessels : 0));
    s.matrix = clamp(s.matrix + (s.bt > 2 ? h * (0.13 / Math.max(0.35, d)) * supply * (0.25 + s.vessels) * (1 - s.matrix) * (1 - 0.6 * s.infl) : 0));
    // La epidermis migra sobre matriz provisional: en una herida profunda espera al tejido de granulación.
    s.epi = clamp(s.epi + (s.bt > 0.8 ? h * (0.32 / (0.4 + d)) * supply * clamp(d < 0.5 ? 1 : s.matrix * 1.6) * (1.02 - s.epi) : 0));
    s.area = 1 - s.epi;
    s.mature = clamp(s.mature + h * 0.022 * s.matrix * s.epi * (1 - s.mature) * supply);
    setStage(s, s.epi > 0.97 && s.matrix > 0.85 ? 3 : s.matrix > 0.08 || s.epi > 0.2 ? 2 : s.infl > 0.3 ? 1 : 0);
    if (s.bt > 100) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ woundArea: 100 * s.area, epithelium: 100 * s.epi, matrixIndex: 100 * s.matrix, vesselIndex: 100 * s.vessels, inflammation: 100 * s.infl, collagenMaturity: 100 * s.mature }),
});

// ── Pelo y uña ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface HairState extends ModelState { len: number; phase: number; inPhase: number; grown: number; rise: number; hairs: number }
export const hair = defineModel<HairState>({
  id: 'hair', unit: 'mo', loops: true,
  init: () => ({ len: 0.4, phase: 0, inPhase: 0, grown: 0, rise: 0, hairs: 1 }),
  step(s, dt) {
    const h = dt * (s.phase === 0 ? 1.4 : 0.35);
    s.bt += h;
    s.inPhase += h;
    const ana = 12 * num(s.p, 'anagenYears', 3);
    // Solo la matriz del bulbo produce tallo: 1 cm/mes en anágena; el tallo ya formado no se divide.
    if (s.phase === 0) {
      const g = h * num(s.p, 'hairGrowth', 1);
      s.len += g;
      s.grown += g;
    } else if (s.phase === 1) s.rise = clamp(s.inPhase / 0.6);
    const dur = [ana, 0.6, 3, 0.5][s.phase];
    if (s.inPhase >= dur) {
      s.inPhase = 0;
      s.phase = (s.phase + 1) % 4;
      if (s.phase === 0) { s.len = 0.05; s.rise = 0; s.hairs++; }
      setStage(s, s.phase);
    }
  },
  observe: (s) => ({ hairLength: s.len, matrixActivity: s.phase === 0 ? 100 : s.phase === 1 ? 15 : 0, hairCount: s.hairs }),
});

export interface NailState extends ModelState { u: number; len: number; mark: number; made: number }
export const nail = defineModel<NailState>({
  id: 'nail', unit: 'd', loops: true,
  init: () => ({ u: 0, len: 14, mark: 0, made: 0 }),
  act: { trim: (s) => { s.len = 12.5; s.ev++; } },
  step(s, dt) {
    const h = dt * 6;
    s.bt += h;
    const g = 0.1 * num(s.p, 'nailGrowth', 1) * h;
    s.len = Math.min(18, s.len + g);
    s.made += g;
    s.mark += g;
    if (s.mark > s.len) s.mark = 0;
    // Marca en la lámina: 0–3 mm matriz, hasta 11 mm lecho, después borde libre.
    s.u = s.mark;
    setStage(s, s.mark < 1.2 ? 0 : s.mark < 3 ? 1 : s.mark < 11 ? 2 : 3);
  },
  observe: (s) => ({ nailLength: s.len, markPosition: s.mark, nailMade: s.made }),
});

// ── Articulación ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface JointState extends ModelState { ang: number; w: number; cyc: number; load: number }
export const JOINT_RANGE: Record<string, [number, number]> = { hinge: [0, 130], ball: [-30, 100], pivot: [-80, 80], saddle: [-25, 50], plane: [-10, 10], condyloid: [-60, 70] };
export const joint = defineModel<JointState>({
  id: 'joint', unit: 's', loops: true,
  init: () => ({ ang: 5, w: 0, cyc: 0, load: 0 }),
  step(s, dt) {
    s.bt += dt;
    s.cyc += dt * 0.16 * num(s.p, 'jointSpeed', 1);
    const [lo, hi] = JOINT_RANGE[opt(s.p, 'jointType', 'hinge')];
    const amp = num(s.p, 'jointRange', 0.8);
    const goal = lo + (hi - lo) * amp * (0.5 - 0.5 * Math.cos(s.cyc * Math.PI * 2));
    const acc = 60 * (goal - s.ang) - 13 * s.w;
    s.w += dt * acc;
    s.ang = clamp(s.ang + dt * s.w, lo, hi);
    s.load = clamp(Math.abs(acc) / 900 + 0.2);
    const x = s.cyc % 1;
    setStage(s, x < 0.08 || x > 0.92 ? 0 : x < 0.45 ? 1 : x < 0.55 ? 2 : 3);
  },
  observe: (s) => ({ jointAngle: s.ang, jointVelocity: s.w }),
});

// ── Remodelación y fractura ──────────────────────────────────────────────────────────────────────────────────────────

export interface RemodelState extends ModelState { depth: number; fill: number; mineral: number; mass: number; cycles: number; day: number }
const BMU = [4, 14, 14, 91, 20];
export const remodel = defineModel<RemodelState>({
  id: 'remodel', unit: 'd', loops: true,
  init: () => ({ depth: 0, fill: 0, mineral: 0, mass: 100, cycles: 0, day: 0 }),
  step(s, dt) {
    const h = dt * [1.2, 2.2, 3, 8, 6][s.stage];
    s.bt += h;
    s.day += h;
    const ratio = num(s.p, 'formation', 1);
    const res = num(s.p, 'resorption', 1);
    if (s.stage === 1) s.depth = clamp(s.day / BMU[1]) * res;
    if (s.stage === 3) { s.fill = clamp(s.day / BMU[3]) * Math.min(1.25, ratio) * s.depth; s.mineral = clamp((s.day - 12) / BMU[3]); }
    if (s.stage === 4) s.mineral = relax(s.mineral, 1, 10, h);
    if (s.day >= BMU[s.stage]) {
      s.day = 0;
      if (s.stage === 4) {
        s.mass += (s.fill - s.depth) * 2;
        s.mass = clamp(s.mass, 20, 160);
        s.depth = 0; s.fill = 0; s.mineral = 0; s.cycles++;
      }
      setStage(s, (s.stage + 1) % 5);
    }
  },
  observe: (s) => ({ boneMass: s.mass + (s.fill - s.depth) * 2, resorbed: 100 * s.depth, formed: 100 * s.fill, mineralized: 100 * s.mineral, bmuCycles: s.cycles }),
});

export interface FractureState extends ModelState { hema: number; soft: number; hard: number; remod: number; strength: number; motion: number }
export const fracture = defineModel<FractureState>({
  id: 'fracture', unit: 'wk',
  init: () => ({ hema: 0, soft: 0, hard: 0, remod: 0, strength: 0, motion: 0 }),
  step(s, dt) {
    const h = dt * (0.12 + s.bt * 0.03);
    s.bt += h;
    const stab = num(s.p, 'stability', 0.9);
    const perf = num(s.p, 'tissuePerfusion', 1);
    const sup = hill(perf, 0.4, 2) * 1.16;
    s.hema = s.bt < 1.2 ? relax(s.hema, 1, 0.12, h) : relax(s.hema, 0, 1.6, h);
    s.soft = clamp(s.soft + h * (s.bt > 0.6 ? 0.42 * sup * (1 - s.soft - s.hard * 0.4) : 0) - h * 0.24 * s.soft * (s.hard > 0.15 ? 1 : 0));
    // El callo se osifica solo si hay riego y poco movimiento entre fragmentos.
    s.hard = clamp(s.hard + h * 0.26 * sup * hill(stab, 0.45, 4) * 1.05 * hill(s.soft + s.hard, 0.35, 3) * (1 - s.hard));
    s.remod = clamp(s.remod + (s.hard > 0.8 ? h * 0.035 * (1 - s.remod) * sup : 0));
    s.strength = clamp(0.12 * s.soft + 0.7 * s.hard + 0.3 * s.remod);
    s.motion = (1 - stab) * (1 - s.strength);
    setStage(s, s.hard > 0.85 ? 3 : s.hard > 0.18 ? 2 : s.soft > 0.12 ? 1 : 0);
    if (s.bt > 70) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ callus: 100 * clamp(s.soft + s.hard * (1 - 0.6 * s.remod)), mineralIndex: 100 * s.hard, strengthIndex: 100 * s.strength, fragmentMotion: 100 * s.motion }),
});

// ── Sarcómero ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Longitudes (µm) que no cambian durante la contracción. */
export const SARCO = { actin: 1.0, myosin: 1.6, z: 0.05, bare: 0.2 };
export interface SarcoState extends ModelState {
  ca: number; act: number; xb: number; force: number; L: number; atp: number; pcr: number; pi: number;
  heads: number[]; cycles: number; last: number; used: number; pulse: number;
}
/** Solapamiento activo según la longitud (rama descendente lineal, meseta 2,0–2,2 µm, rama ascendente). */
export function overlap(L: number): number {
  if (L <= 1.3 || L >= 3.6) return 0;
  if (L < 2) return clamp((L - 1.3) / 0.7);
  if (L <= 2.2) return 1;
  return (3.6 - L) / 1.4;
}
export const sarcomere = defineModel<SarcoState>({
  id: 'sarcomere', unit: 'ms', loops: true,
  init: () => ({ ca: 0, act: 0, xb: 0, force: 0, L: 2.5, atp: 1, pcr: 1, pi: 0, heads: Array.from({ length: 10 }, (_, i) => 4 + (i % 5) * 0.02), cycles: 0, last: -1, used: 0, pulse: 0 }),
  step(s, dt) {
    const slow = 0.12;
    const h = dt * slow;
    s.bt += h * 1000;
    const freq = num(s.p, 'stimHz', 12);
    const load = num(s.p, 'load', 0.3);
    const supply = num(s.p, 'atpSupply', 1);
    const rel = num(s.p, 'caRelease', 1) * (1 - 0.55 * hill(s.pi, 0.6, 3));
    const fatigueX = flag(s.p, 'fatigueFast') ? 14 : 1;
    const k0 = Math.floor(s.pulse);
    s.pulse += h * freq;
    if (Math.floor(s.pulse) !== k0) s.ca = Math.min(1.4, s.ca + 0.75 * rel);
    s.ca = relax(s.ca, 0, 0.055 / Math.max(0.15, hill(s.atp, 0.15, 2)), h);
    s.act = relax(s.act, hill(s.ca, 0.32, 3), 0.012, h);
    const ov = overlap(s.L);
    const det = hill(s.atp, 0.06, 2);
    s.xb = clamp(s.xb + h * (45 * s.act * (1 - s.xb) * hill(s.atp, 0.02, 2) - 28 * s.xb * det));
    s.force = 1.45 * s.xb * ov * (1 - 0.35 * hill(s.pi, 0.7, 2));
    const passive = 0.9 * Math.max(0, s.L - 2.6) - 1.4 * Math.max(0, 1.75 - s.L);
    s.L = clamp(s.L + h * 9 * (load * 0.9 + 0.35 * (2.5 - s.L) - s.force - passive), 1.65, 3.2);
    const burn = 0.5 * s.xb * det;
    s.used += h * burn;
    s.pcr = clamp(s.pcr + h * fatigueX * (0.06 * supply * (1 - s.pcr) - 0.12 * burn));
    s.pi = clamp(1 - s.pcr);
    s.atp = relax(s.atp, clamp(supply * 1.2) * (0.35 + 0.65 * hill(s.pcr, 0.15, 2)), 0.5, h * fatigueX);
    // Cabezas de miosina: 0 unida con ADP+Pi, 1 golpe de fuerza, 2 rigor (sin nucleótido), 3 ATP unido y separada, 4 rearmada.
    s.heads = s.heads.map((x, i) => {
      const st = Math.floor(x);
      const gate = st === 4 ? hill(s.act, 0.25, 3) * (ov > 0 ? 1 : 0) : st === 2 ? det : 1;
      const jitter = 0.85 + 0.3 * ((i * 7) % 10) / 10;
      let n = x + dt * 1.5 * gate * jitter;
      if (st === 4 && gate < 0.05) n = Math.min(x + dt * 0.5, 4.9);
      if (st === 2 && gate < 0.05) n = Math.min(x + dt * 0.5, 2.9);
      if (n >= 5) { n -= 5; s.cycles++; }
      return n;
    });
    setStage(s, s.p.mode === 'fatigue' ? (s.pi > 0.55 ? 3 : s.pi > 0.3 ? 2 : s.xb > 0.05 ? 1 : 0) : s.p.mode === 'bridge' ? Math.floor(s.heads[0]) : s.act < 0.08 ? 0 : s.L > 2.46 && s.force < load ? 1 : s.act > 0.3 ? 2 : 3);
  },
  observe: (s) => ({ forceRel: s.force, sarcomereLength: s.L, calciumRel: s.ca, atpLevel: s.atp, phosphocreatine: s.pcr, phosphate: s.pi, bridgeCycles: s.cycles, overlapObs: 100 * overlap(s.L) }),
  validate: (s) => (s.L < 1.6 || s.L > 3.3 ? ['SARCOMERE_LENGTH'] : []),
});

// ── Linfa y defensa ──────────────────────────────────────────────────────────────────────────────────────────────────

export interface LymphState extends ModelState { isf: number; filt: number; lymph: number; ph: number; valve: number; edema: number; total: number; ret: number; inn: number }
export const lymph = defineModel<LymphState>({
  id: 'lymph', unit: 'h', loops: true,
  init: () => ({ isf: 1, filt: 0, lymph: 0, ph: 0, valve: 0, edema: 0, total: 0, ret: 0, inn: 0 }),
  step(s, dt) {
    const h = dt * 0.8;
    s.bt += h;
    const pc = num(s.p, 'capillaryP', 17);
    const fn = num(s.p, 'lymphFunction', 1);
    const move = num(s.p, 'movement', 0.6);
    // Starling con fuerzas netas (mmHg) en unidades relativas de flujo: ~3 L/día pasan a la linfa en condiciones de referencia.
    const pif = -3 + 9 * (s.isf - 1);
    s.filt = Math.max(-0.1, 0.125 * (pc - pif - 0.9 * (28 - 8)) / 2);
    s.lymph = fn * (0.35 + 1.1 * move) * 0.125 * clamp(1 + 3 * (s.isf - 1), 0, 4);
    s.isf = Math.max(0.6, s.isf + h * (s.filt - s.lymph) * 0.25);
    s.inn += h * s.filt;
    s.ret += h * s.lymph;
    s.ph += dt * (0.2 + 2.2 * s.lymph);
    s.valve = Math.sin(s.ph * Math.PI * 2);
    s.edema = clamp((s.isf - 1.15) / 0.6);
    const c = Math.floor(s.ph) % 4;
    setStage(s, s.edema > 0.3 ? 4 : c);
  },
  observe: (s) => ({ interstitial: 100 * s.isf, filtration: s.filt * 24, lymphFlow: s.lymph * 24, edemaIndex: 100 * s.edema }),
});

export interface ImmuneState extends ModelState { ag: number; innate: number; apc: number; naive: number; eff: number; plasma: number; ab: number; mem: number; expo: number; since: number; peak: number }
export const immune = defineModel<ImmuneState>({
  id: 'immune', unit: 'd',
  init: () => ({ ag: 1, innate: 0, apc: 0, naive: 1, eff: 0, plasma: 0, ab: 0, mem: 0, expo: 1, since: 0, peak: 1 }),
  act: { expose: (s) => { s.ag += 1; s.expo++; s.since = 0; s.done = false; s.ev++; } },
  step(s, dt) {
    const h = dt * 0.45;
    s.bt += h;
    s.since += h;
    const inn = num(s.p, 'innate', 1);
    const ada = num(s.p, 'adaptive', 1);
    const g = 0.9 * s.ag * (1 - s.ag / 14);
    s.ag = Math.max(0, s.ag + h * (g - s.ag * (0.55 * inn * s.innate + 1.5 * s.eff + 1.7 * s.ab)));
    if (s.ag < 0.01) s.ag = 0;
    s.innate = relax(s.innate, hill(s.ag, 0.6), 0.6, h);
    s.apc = relax(s.apc, hill(s.ag, 0.8) * (0.3 + 0.7 * s.innate), 1.4, h);
    // La memoria acorta el retraso y aumenta la expansión en la segunda exposición.
    const lag = s.mem > 0.15 ? 1 : hill(s.since, 5, 5);
    s.eff = Math.max(0, s.eff + h * (ada * lag * s.apc * (0.03 + 1.6 * s.eff + 0.9 * s.mem) * (1 - s.eff) - 0.22 * s.eff));
    s.plasma = relax(s.plasma, s.eff * ada, 1.6, h);
    s.ab = Math.max(0, s.ab + h * (0.5 * s.plasma * (1 + s.mem) - 0.045 * s.ab));
    s.mem = clamp(s.mem + h * 0.09 * s.eff * (1 - s.mem));
    s.peak = Math.max(s.peak, s.ag);
    if (s.expo === 1 && s.since > 32) { s.ag += 1; s.expo = 2; s.since = 0; s.ev++; }
    setStage(s, s.expo > 1 && s.since < 8 ? 5 : s.ag === 0 || (s.ag < 0.05 && s.since > 9) ? 4 : s.eff > 0.3 || s.ab > 0.3 ? 3 : s.apc > 0.25 && s.since > 2.5 ? 2 : s.innate > 0.2 ? 1 : 0);
    if (s.expo > 1 && s.since > 24) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ antigen: s.ag, innateCells: 100 * s.innate, effectorCells: 100 * s.eff, antibodies: s.ab, memoryCells: 100 * s.mem, exposures: s.expo }),
});

export interface InflamState extends ModelState { dmg: number; med: number; perm: number; neu: number; mac: number; debris: number; ph: number }
export const inflammation = defineModel<InflamState>({
  id: 'inflammation', unit: 'h',
  init: (p) => ({ dmg: num(p, 'injury', 0.7), med: 0, perm: 0, neu: 0, mac: 0, debris: num(p, 'injury', 0.7), ph: 0 }),
  step(s, dt) {
    const h = dt * (0.5 + s.bt * 0.05);
    s.bt += h;
    const resp = num(s.p, 'leukocytes', 1);
    s.med = relax(s.med, clamp(s.debris * 1.3 * (1 - 0.6 * s.mac)), 1.2, h);
    s.perm = relax(s.perm, s.med, 0.8, h);
    s.neu = relax(s.neu, clamp(resp * s.med * hill(s.bt, 3, 2) * 1.2), s.bt < 24 ? 5 : 14, h);
    s.mac = relax(s.mac, clamp(resp * hill(s.bt, 30, 3) * (s.debris > 0.02 ? 1 : 0.35)), 14, h);
    s.debris = Math.max(0, s.debris - h * s.debris * (0.02 * s.neu + 0.05 * s.mac));
    s.ph += dt;
    setStage(s, s.bt < 1 ? 0 : s.neu < 0.25 && s.bt < 20 ? 1 : s.mac < 0.4 && s.bt < 60 ? 2 : s.debris > 0.12 ? 3 : 4);
    if (s.bt > 150) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ mediators: 100 * s.med, permeability: 100 * s.perm, neutrophils: 100 * s.neu, macrophages: 100 * s.mac, debris: 100 * s.debris }),
});

export interface PhagoState extends ModelState { u: number; eaten: number }
export const phagocytosis = defineModel<PhagoState>({
  id: 'phagocytosis', unit: 'min', loops: true,
  init: () => ({ u: 0, eaten: 0 }),
  step(s, dt) {
    s.bt += dt * 2;
    const op = num(s.p, 'opsonins', 0.6);
    const lys = num(s.p, 'lysosomes', 1);
    const r = s.u < 1 ? 0.28 : s.u < 3 ? 0.1 + 0.26 * op : 0.24 * Math.max(0.05, lys);
    const b = s.u;
    cohort(s, r, dt, 6, true);
    if (s.u < b) s.eaten++;
  },
  observe: (s) => ({ particleIntact: 100 * clamp(1 - Math.max(0, s.u - 3.5) / 1.5), eaten: s.eaten }),
});

// ── Digestión, enzimas y absorción ───────────────────────────────────────────────────────────────────────────────────

export interface DigestState extends ModelState {
  u: number;
  /** Gramos de polímero sin digerir, producto absorbible y absorbido: almidón, proteína y grasa. */
  poly: number[]; prod: number[]; abs: number[]; bile: number; init0: number[]; mix: number;
}
export const digestion = defineModel<DigestState>({
  id: 'digestion', unit: 'h',
  init: () => ({ u: 0, poly: [60, 25, 20], prod: [0, 0, 0], abs: [0, 0, 0], bile: 0, init0: [60, 25, 20], mix: 0 }),
  step(s, dt) {
    const rate = [0.35, 0.5, 0.09, 0.22, 0.07, 0.08][Math.min(5, Math.floor(s.u))];
    const hours = [0.02, 0.003, 3, 0.7, 4, 20][Math.min(5, Math.floor(s.u))];
    const h = dt * rate * hours;
    s.bt += h;
    s.mix += dt;
    const ph = num(s.p, 'gastricPH', 2);
    const panc = num(s.p, 'pancreatic', 1);
    const bile = num(s.p, 'bileFlow', 1);
    const area = num(s.p, 'surfaceArea', 1);
    const st = Math.floor(s.u);
    s.bile = relax(s.bile, st === 3 || st === 4 ? bile : 0, 1, dt);
    // Constantes de primer orden (1/h) por región: qué enzimas actúan depende del lugar.
    const pepsin = Math.exp(-Math.pow((ph - 2) / 1.3, 2));
    const k = [
      st === 0 ? 9 : st === 3 || st === 4 ? 3.2 * panc : 0,
      st === 2 ? 0.28 * pepsin : st === 3 || st === 4 ? 2.4 * panc : 0,
      st === 2 ? 0.05 : st === 3 || st === 4 ? 2.6 * panc * (0.12 + 0.88 * s.bile) : 0,
    ];
    for (let i = 0; i < 3; i++) {
      const d = s.poly[i] * (1 - Math.exp(-k[i] * h));
      s.poly[i] -= d;
      s.prod[i] += d;
      const a = st === 4 || st === 3 ? s.prod[i] * (1 - Math.exp(-(st === 4 ? 1.6 : 0.5) * area * h)) : 0;
      s.prod[i] -= a;
      s.abs[i] += a;
    }
    cohort(s, rate, dt, 6, false);
  },
  observe: (s) => ({
    starchLeft: s.poly[0], proteinLeft: s.poly[1], fatLeft: s.poly[2], sugarAbs: s.abs[0], aminoAbs: s.abs[1], lipidAbs: s.abs[2],
    absorbedPct: (100 * (s.abs[0] + s.abs[1] + s.abs[2])) / 105,
  }),
  validate: (s) => (s.init0.some((m, i) => Math.abs(m - s.poly[i] - s.prod[i] - s.abs[i]) > 1e-6) ? ['NUTRIENT_BALANCE'] : []),
});

export interface AbsorbState extends ModelState { u: number; lumen: number[]; blood: number; lacteal: number; aa: number; cell: number[]; ph: number; m0: number }
export const absorption = defineModel<AbsorbState>({
  id: 'absorption', unit: 'min', loops: false,
  init: () => ({ u: 0, lumen: [100, 60, 60], blood: 0, aa: 0, lacteal: 0, cell: [0, 0, 0], ph: 0, m0: 220 }),
  step(s, dt) {
    const h = dt * 1.5;
    s.bt += h;
    const area = num(s.p, 'surfaceArea', 1);
    const na = num(s.p, 'naGradient', 1);
    s.ph += dt * 0.5;
    const up = [3.2 * area * na * hill(s.lumen[0], 25), 2.2 * area * na * hill(s.lumen[1], 20), 1.7 * area * hill(s.lumen[2], 20)];
    const out = [0.12 * s.cell[0], 0.12 * s.cell[1], 0.05 * s.cell[2]];
    for (let i = 0; i < 3; i++) {
      const a = Math.min(s.lumen[i], h * up[i]);
      const b = Math.min(s.cell[i], h * out[i]);
      s.lumen[i] -= a;
      s.cell[i] += a - b;
      if (i === 0) s.blood += b;
      else if (i === 1) s.aa += b;
      else s.lacteal += b;
    }
    s.u = (s.t * 0.22) % 4;
    setStage(s, Math.floor(s.u));
    if (s.lumen[0] + s.lumen[1] + s.lumen[2] < 1) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ lumenLeft: (100 * (s.lumen[0] + s.lumen[1] + s.lumen[2])) / s.m0, glucoseBlood: s.blood, aminoBlood: s.aa, lipidLymph: s.lacteal, absorptionRate: s.bt > 0 ? (s.m0 - s.lumen[0] - s.lumen[1] - s.lumen[2]) / s.bt : 0 }),
  validate: (s) => (Math.abs(s.m0 - [...s.lumen, ...s.cell, s.blood, s.aa, s.lacteal].reduce((a, b) => a + b, 0)) > 1e-6 ? ['NUTRIENT_BALANCE'] : []),
});

/** Enzimas con su sustrato, pH óptimo y anchura. Vmax y Km en unidades relativas (µM y µM/s didácticas). */
export const ENZYMES: Record<string, { ph: number; width: number; km: number; vmax: number; products: number; tOpt: number }> = {
  amylase: { ph: 6.9, width: 1.4, km: 40, vmax: 10, products: 2, tOpt: 37 },
  pepsin: { ph: 2, width: 1.1, km: 30, vmax: 8, products: 2, tOpt: 37 },
  trypsin: { ph: 8, width: 1.5, km: 25, vmax: 9, products: 2, tOpt: 37 },
  peptidase: { ph: 7.4, width: 1.5, km: 20, vmax: 8, products: 2, tOpt: 37 },
  lipase: { ph: 8, width: 1.6, km: 35, vmax: 9, products: 3, tOpt: 37 },
  lactase: { ph: 6, width: 1.4, km: 30, vmax: 7, products: 2, tOpt: 37 },
  sucrase: { ph: 6.2, width: 1.4, km: 28, vmax: 8, products: 2, tOpt: 37 },
  carbonic: { ph: 7.4, width: 2, km: 60, vmax: 30, products: 2, tOpt: 37 },
};
export const phFactor = (e: string, ph: number) => Math.exp(-Math.pow((ph - ENZYMES[e].ph) / ENZYMES[e].width, 2));
export const tempFactor = (T: number, opt = 37) => (T <= opt ? Math.pow(2, (T - opt) / 10) : Math.exp(-Math.pow((T - opt) / 7, 2)));
export const michaelis = (s: number, vmax: number, km: number) => (vmax * s) / (km + s);

export interface EnzymeState extends ModelState { s: number; pr: number; c: number; turn: number; v: number; s0: number; mix: number }
export const enzyme = defineModel<EnzymeState>({
  id: 'enzyme', unit: 'ev', loops: false,
  init: (p) => ({ s: num(p, 'substrate', 60), pr: 0, c: 0, turn: 0, v: 0, s0: num(p, 'substrate', 60), mix: 0 }),
  act: { addSubstrate: (s) => { s.s += 40; s.s0 += 40; s.done = false; s.ev++; } },
  step(s, dt) {
    s.bt += dt;
    const e = opt(s.p, 'enzyme', 'amylase');
    const E = ENZYMES[e] ?? ENZYMES.amylase;
    const km = E.km * (1 + 3 * num(s.p, 'inhibitor', 0));
    const f = phFactor(e in ENZYMES ? e : 'amylase', num(s.p, 'ph', E.ph)) * tempFactor(num(s.p, 'temp', 37), E.tOpt);
    s.v = michaelis(s.s, E.vmax, km) * f;
    const d = Math.min(s.s, s.v * dt * 0.3);
    s.s -= d;
    s.pr += d;
    // Una molécula de enzima: su ciclo va al ritmo de v/Vmax.
    const r = s.v / E.vmax;
    const b = Math.floor(s.c);
    s.c += dt * 1.8 * r;
    s.mix += dt * (0.3 + 0.7 * tempFactor(Math.min(37, num(s.p, 'temp', 37))));
    if (Math.floor(s.c / 4) !== Math.floor((s.c - dt * 1.8 * r) / 4)) s.turn++;
    if (Math.floor(s.c) !== b) setStage(s, Math.floor(s.c) % 4);
    if (s.s < 0.5) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ substrateLeft: s.s, productMade: s.pr, rate: s.v, turnovers: s.turn }),
  validate: (s) => (Math.abs(s.s0 - s.s - s.pr) > 1e-6 ? ['SUBSTRATE_BALANCE'] : []),
});

export interface LiverState extends ModelState { u: number; gly: number; g: number; urea: number; nh3: number; bile: number; ph: number }
export const liver = defineModel<LiverState>({
  id: 'liver', unit: 'h', loops: true,
  init: () => ({ u: 0, gly: 60, g: 90, urea: 0, nh3: 1, bile: 0, ph: 0 }),
  step(s, dt) {
    const h = dt * 0.12;
    s.bt += h;
    s.ph += dt * 0.4;
    const fed = num(s.p, 'portalGlucose', 0.7);
    const net = 14 * (fed - 0.35) * (fed > 0.35 ? 1 - s.gly / 110 : clamp(s.gly / 10));
    s.gly = clamp(s.gly + h * net, 0, 110);
    s.g = relax(s.g, 85 + 45 * fed, 1, h);
    s.nh3 = Math.max(0, s.nh3 + h * (2 * num(s.p, 'aminoLoad', 0.5) - 2.4 * hill(s.nh3, 1)));
    s.urea += h * 1.2 * hill(s.nh3, 1);
    s.bile += h * 25 * num(s.p, 'bileFlow', 1);
    cohort(s, 0.2, dt, 5, true);
  },
  observe: (s) => ({ glycogen: s.gly, glycemia: s.g, ammonia: s.nh3, ureaMade: s.urea, bileMade: s.bile }),
});

export interface PancreasState extends ModelState { u: number; acid: number; secretin: number; cck: number; bic: number; zym: number; ph: number; ins: number; glu: number; flow: number }
export const pancreas = defineModel<PancreasState>({
  id: 'pancreas', unit: 'min', loops: true,
  init: () => ({ u: 0, acid: 1, secretin: 0, cck: 0, bic: 0, zym: 0, ph: 3, ins: 0.2, glu: 0.8, flow: 0 }),
  step(s, dt) {
    s.bt += dt * 1.5;
    const chyme = num(s.p, 'chymeAcid', 0.6);
    const fat = num(s.p, 'chymeFat', 0.5);
    const gl = num(s.p, 'bloodGlucose', 110);
    s.secretin = relax(s.secretin, hill(7 - s.ph, 2.5, 2), 1.5, dt);
    s.cck = relax(s.cck, fat, 2, dt);
    s.bic = relax(s.bic, s.secretin, 1, dt);
    s.zym = relax(s.zym, s.cck, 1, dt);
    s.ph = relax(s.ph, clamp(7.8 - 5.2 * chyme + 6 * s.bic * Math.sqrt(chyme), 2, 8), 2, dt);
    s.ins = relax(s.ins, hill(gl, 150, 4), 1, dt);
    s.glu = relax(s.glu, 1 - hill(gl, 90, 4), 1, dt);
    s.flow += dt * (0.2 + 0.5 * (s.bic + s.zym));
    cohort(s, 0.2, dt, 5, true);
  },
  observe: (s) => ({ duodenalPH: s.ph, secretin: 100 * s.secretin, cck: 100 * s.cck, bicarbonate: 100 * s.bic, zymogens: 100 * s.zym, insulinRel: 100 * s.ins, glucagonRelP: 100 * s.glu }),
});

// ── Nefrona ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface NephronState extends ModelState { u: number; fl: number; urineT: number; adh: number }
export const NEPHRON = { kf: 12.5, pBow: 15, piGc: 30, tmGlucose: 375, plasmaNa: 140, plasmaUrea: 5, creat: 0.08 };
/** Reabsorción de glucosa con saturación y esparcimiento suave cerca del transporte máximo (mg/min). */
export const glucoseReabsorbed = (load: number, tm = NEPHRON.tmGlucose) => {
  const a = load + tm + 2;
  return (a - Math.sqrt(a * a - 4 * load * tm)) / 2;
};
export function nephronBalance(p: ModelState['p'], adh: number) {
  const nfp = num(p, 'glomerularP', 55) - NEPHRON.pBow - NEPHRON.piGc;
  const gfr = Math.max(0, NEPHRON.kf * nfp);
  const aldo = num(p, 'aldosteroneLevel', 0.5);
  const water = { prox: 0.65 * gfr, loop: 0.15 * gfr, dist: 0.08 * gfr, coll: 0 };
  const left = gfr - water.prox - water.loop - water.dist;
  water.coll = left * (0.03 + 0.935 * (1 - Math.pow(1 - adh, 3)));
  const urine = left - water.coll;
  const naF = (gfr * NEPHRON.plasmaNa) / 1000;
  const naR = naF * (0.65 + 0.25 + 0.05 + lerp(0.03, 0.048, aldo));
  const gluF = (gfr * num(p, 'plasmaGlucose', 90)) / 100;
  const gluR = gluF > 0 ? Math.min(gluF, glucoseReabsorbed(gluF)) : 0;
  const ureaF = (gfr * NEPHRON.plasmaUrea) / 1000;
  const ureaR = ureaF * lerp(0.4, 0.55, adh);
  // Ácido orgánico secretado en el túbulo proximal (µmol/min): aparece en la orina más de lo que se filtró.
  const paF = gfr * 0.1;
  const paS = 40 * num(p, 'secretionRate', 1);
  return { nfp, gfr, water, urine, na: { f: naF, r: naR, s: 0, e: naF - naR }, glu: { f: gluF, r: gluR, s: 0, e: gluF - gluR }, urea: { f: ureaF, r: ureaR, s: 0, e: ureaF - ureaR }, acid: { f: paF, r: 0, s: paS, e: paF + paS } };
}
export const nephron = defineModel<NephronState>({
  id: 'nephron', unit: 'min', loops: true,
  init: (p) => ({ u: num(p, 'from', 0), stage: num(p, 'from', 0), fl: 0, urineT: 0, adh: num(p, 'adhLevel', 0.6) }),
  step(s, dt) {
    s.bt += dt * 0.5;
    s.adh = relax(s.adh, num(s.p, 'adhLevel', 0.6), 1.5, dt);
    const b = nephronBalance(s.p, s.adh);
    s.fl += dt * 0.12 * clamp(b.gfr / 125, 0, 2);
    s.urineT += dt * 0.5 * b.urine;
    const from = num(s.p, 'from', 0);
    const to = num(s.p, 'to', 5);
    if (b.gfr > 0) {
      s.u += dt * 0.2;
      if (s.u >= to) { s.u = from; s.ev++; }
    }
    setStage(s, Math.floor(s.u));
  },
  observe(s) {
    const b = nephronBalance(s.p, s.adh);
    const osm = b.urine > 0.01 ? clamp((2 * b.na.e * 1000 + 260 + b.urea.e * 1000 + (b.glu.e / 180) * 1000) / b.urine, 40, 1400) : NaN;
    return { gfr: b.gfr, netFiltration: b.nfp, urineFlow: b.urine, urineOsm: osm, glucoseFiltered: b.glu.f, glucoseReab: b.glu.r, glucoseExcreted: b.glu.e, sodiumExcreted: b.na.e * 1000, acidFiltered: b.acid.f, acidSecreted: b.acid.s, acidExcreted: b.acid.e };
  },
  validate(s) {
    const b = nephronBalance(s.p, s.adh);
    const out: string[] = [];
    for (const k of ['na', 'glu', 'urea', 'acid'] as const) if (Math.abs(b[k].e - (b[k].f - b[k].r + b[k].s)) > 1e-9 || b[k].e < -1e-9) out.push(`SOLUTE_${k}`);
    if (Math.abs(b.gfr - (b.water.prox + b.water.loop + b.water.dist + b.water.coll + b.urine)) > 1e-9) out.push('WATER');
    return out;
  },
});

// ── Micción ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface BladderState extends ModelState { vol: number; det: number; inner: number; ext: number; signal: number; mode: number; flow: number; inT: number; outT: number; v0: number; ph: number }
export const bladder = defineModel<BladderState>({
  id: 'bladder', unit: 'min', loops: true,
  init: () => ({ vol: 60, det: 0, inner: 1, ext: 1, signal: 0, mode: 0, flow: 0, inT: 0, outT: 0, v0: 60, ph: 0 }),
  step(s, dt) {
    const voiding = s.mode === 2;
    const h = dt * (voiding ? 0.045 : 12);
    s.bt += h;
    s.ph += dt;
    const fill = num(s.p, 'ureterFlow', 1.5);
    const cap = num(s.p, 'capacity', 450);
    s.signal = relax(s.signal, hill(s.vol, cap * 0.62, 4), 0.4, dt);
    const intent = opt(s.p, 'voluntary', 'auto');
    const allow = intent === 'void' ? s.vol > 25 : intent === 'hold' ? s.vol > cap * 1.35 : s.vol > cap;
    if (s.mode !== 2 && allow) { s.mode = 2; }
    else if (s.mode === 2 && s.vol < 12) { s.mode = 0; }
    else if (s.mode === 0 && s.signal > 0.35) s.mode = 1;
    const v = s.mode === 2;
    // Micción: contrae el detrusor y se relajan la salida vesical y el esfínter externo (coordinación del tronco encefálico).
    s.det = relax(s.det, v ? 1 : 0.05, 0.8, dt);
    s.inner = relax(s.inner, v ? 0 : 1, 0.8, dt);
    s.ext = relax(s.ext, v ? 0 : 1, 0.5, dt);
    s.flow = 25 * 60 * s.det * (1 - s.inner) * (1 - s.ext) * hill(s.vol, 30, 1.5);
    const out = Math.min(s.vol, h * s.flow * (v ? 1 : 0));
    s.vol += h * fill - out;
    s.inT += h * fill;
    s.outT += out;
    setStage(s, s.mode === 2 ? (s.det < 0.5 ? 2 : 3) : s.mode === 1 ? 1 : 0);
  },
  observe: (s) => ({ bladderVolume: s.vol, stretchSignal: 100 * s.signal, detrusor: 100 * s.det, outletTone: 100 * s.inner, externalTone: 100 * s.ext, voidFlow: s.mode === 2 ? s.flow / 60 : 0, continence: s.mode === 2 ? 'voiding' : s.mode === 1 ? 'urge' : 'storing' }),
  validate: (s) => (Math.abs(s.vol - (s.v0 + s.inT - s.outT)) > 1e-6 ? ['BLADDER_BALANCE'] : []),
});
