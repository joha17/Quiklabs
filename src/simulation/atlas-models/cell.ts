/** Metabolismo energético, membrana, división celular y reproducción. Reacciones con conteos enteros y balances. */
import type { ModelState } from '../atlas-world/types';
import { clamp, cohort, defineModel, flag, hill, num, opt, relax, setStage, TAU } from './define';
import { rand } from '../core/rng';

// ── Difusión y ósmosis ───────────────────────────────────────────────────────────────────────────────────────────────

export interface DiffusionState extends ModelState { n: number[]; imp: number[]; v: number[]; j: number; jw: number; ph: number; n0: number; v0: number }
export const diffusionFlux = (D: number, A: number, L: number, c1: number, c2: number) => (D * A * (c1 - c2)) / L;
export const diffusion = defineModel<DiffusionState>({
  id: 'diffusion', unit: 's',
  init: (p) => {
    const c = num(p, 'soluteLeft', 10) / 1000;
    const i = num(p, 'impermeant', 100) / 1000;
    return { n: [c, 0], imp: [0.1, 0.1 + i], v: [1, 1], j: 0, jw: 0, ph: 0, n0: c, v0: 2 };
  },
  step(s, dt) {
    const n = 10;
    const h = dt / n;
    s.bt += dt;
    for (let i = 0; i < n; i++) {
      // J = D·A·(C1−C2)/L en mmol/s, con D en cm²/s, A en cm², C en mmol/cm³ y L en cm.
      const c = [s.n[0] / s.v[0], s.n[1] / s.v[1]];
      s.j = diffusionFlux(num(s.p, 'diffusivity', 1) * 1e-5, num(s.p, 'area', 10), num(s.p, 'thickness', 10) * 1e-4, c[0], c[1]);
      // El agua va hacia donde hay más soluto efectivo (el que no atraviesa); el soluto permeante no sostiene tonicidad.
      const eff = [s.imp[0] / s.v[0], s.imp[1] / s.v[1]];
      s.jw = 0.5 * num(s.p, 'waterPerm', 1) * (eff[1] - eff[0]);
      const dn = s.j * h;
      s.n[0] -= dn;
      s.n[1] += dn;
      const dv = clamp(s.jw * h, -0.02, 0.02);
      s.v[0] -= dv;
      s.v[1] += dv;
    }
    s.ph += dt;
    const rel = Math.abs(s.n[0] / s.v[0] - s.n[1] / s.v[1]) / Math.max(1e-9, s.n0);
    setStage(s, rel > 0.6 ? 0 : rel > 0.04 ? 1 : 2);
    if (rel < 0.002 && Math.abs(s.jw) < 1e-4) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ conc1: (1000 * s.n[0]) / s.v[0], conc2: (1000 * s.n[1]) / s.v[1], fluxJ: s.j * 1e6, waterFlux: s.jw * 1000, vol1: s.v[0], vol2: s.v[1] }),
  validate: (s) => [...(Math.abs(s.n[0] + s.n[1] - s.n0) > 1e-9 ? ['SOLUTE_BALANCE'] : []), ...(Math.abs(s.v[0] + s.v[1] - s.v0) > 1e-9 ? ['WATER_BALANCE'] : [])],
});

// ── Membrana y transportadores ───────────────────────────────────────────────────────────────────────────────────────

export interface MembraneState extends ModelState { u: number; na: number; k: number; glu: number; pump: number; ph: number; atp: number; nk: number }
export const membrane = defineModel<MembraneState>({
  id: 'membrane', unit: 'ev', loops: true,
  init: () => ({ u: 0, na: 12, k: 140, glu: 1, pump: 0, ph: 0, atp: 0, nk: 0 }),
  step(s, dt) {
    s.bt += dt;
    const atp = num(s.p, 'atpSupply', 1);
    const leak = num(s.p, 'channelOpen', 0.4);
    const act = atp * hill(s.na, 14, 3) * 1.6;
    const p0 = Math.floor(s.pump);
    s.pump += dt * 0.3 * act;
    s.atp = Math.floor(s.pump);
    if (Math.floor(s.pump) !== p0) s.ev++;
    const jp = 1.15 * act;
    s.na = clamp(s.na + dt * (0.9 * leak * ((145 - s.na) / 133) - 3 * jp * 0.13), 3, 145);
    s.k = clamp(s.k + dt * (-0.6 * leak * ((s.k - 4) / 136) + 2 * jp * 0.13), 4, 150);
    s.glu = clamp(s.glu + dt * (0.5 * num(s.p, 'glut', 0.6) * (hill(num(s.p, 'glucoseOut', 5), 3) - hill(s.glu, 3)) - 0.09 * s.glu), 0, 20);
    s.ph += dt;
    cohort(s, 0.16, dt, 5, true);
  },
  observe: (s) => ({ naInside: s.na, kInside: s.k, glucoseInside: s.glu, atpUsed: s.atp }),
});

// ── Glucólisis ───────────────────────────────────────────────────────────────────────────────────────────────────────

export const GLYCOLYSIS = ['hexokinase', 'pgi', 'pfk1', 'aldolase', 'tpi', 'gapdh', 'pgk', 'pgm', 'enolase', 'pyruvateKinase'] as const;
/** Metabolitos: el índice k es el sustrato de la enzima k. */
export const METABOLITES = ['glucose', 'g6p', 'f6p', 'f16bp', 'gap_dhap', 'gap2', 'bpg13', 'pg3', 'pg2', 'pep', 'pyruvate'] as const;
export interface GlycoState extends ModelState { k: number; x: number; glc: number; pyr: number; atp: number; adp: number; nad: number; nadh: number; spent: number; made: number; used: number; stalled: boolean; mols: number; c0: number }
export const glycolysis = defineModel<GlycoState>({
  id: 'glycolysis', unit: 'ev',
  init: (p) => { const g = num(p, 'glucoseN', 2); return { k: 0, x: 0, glc: g - 1, pyr: 0, atp: 12, adp: 12, nad: 4, nadh: 0, spent: 0, made: 0, used: 1, stalled: false, mols: 1, c0: g * 6 }; },
  step(s, dt) {
    s.bt += dt;
    const e = num(s.p, 'energyCharge', 0.4);
    // PFK-1 es el paso regulado: mucho ATP (carga energética alta) la frena.
    const rate = s.k === 2 ? 0.75 / (1 + Math.pow(e / 0.6, 4)) : 0.62;
    s.stalled = s.k === 5 && s.nad < 2 && !flag(s.p, 'nadRegen', true);
    if (flag(s.p, 'nadRegen', true) && s.nadh > 0 && s.k !== 5 && s.nadh * dt * 0.4 > 0) {
      if (s.nad < 2) { s.nad += s.nadh; s.nadh = 0; }
    }
    if (s.stalled) return;
    s.x += dt * rate;
    if (s.x < 1) return;
    s.x = 0;
    const n = s.mols;
    if (s.k === 0 || s.k === 2) { s.atp--; s.adp++; s.spent++; }
    if (s.k === 3) s.mols = 2;
    if (s.k === 5) { s.nad -= n; s.nadh += n; }
    if (s.k === 6 || s.k === 9) { s.atp += n; s.adp -= n; s.made += n; }
    s.ev++;
    if (s.k === 9) {
      s.pyr += n;
      // El ATP neto lo gasta la célula: el fondo de adenilatos se mantiene.
      s.atp -= 2;
      s.adp += 2;
      if (s.glc > 0) { s.glc--; s.used++; s.k = 0; s.mols = 1; s.stage = 0; } else { s.mols = 0; s.done = true; s.stage = 9; }
      return;
    }
    s.k++;
    s.stage = s.k;
  },
  observe: (s) => ({ glucoseLeft: s.glc + (s.mols ? 1 : 0), pyruvate: s.pyr, atpNet: s.made - s.spent, atpInvested: s.spent, atpGained: s.made, nadh: s.nadh }),
  validate(s) {
    const out: string[] = [];
    const inFlight = s.mols === 0 ? 0 : 6;
    if (s.glc * 6 + inFlight + s.pyr * 3 !== s.c0) out.push('CARBON');
    if (s.atp + s.adp !== 24) out.push('ADENYLATE');
    if (s.nad + s.nadh !== 4) out.push('NAD');
    if ([s.atp, s.adp, s.nad, s.nadh, s.glc].some((x) => x < 0)) out.push('NEGATIVE');
    return out;
  },
});

// ── Destino del piruvato y ciclo de Krebs ────────────────────────────────────────────────────────────────────────────

export interface PyruvateState extends ModelState { u: number; aerobic: boolean; pyr: number; acoa: number; lac: number; co2: number; nad: number; nadh: number; n0: number }
export const pyruvate = defineModel<PyruvateState>({
  id: 'pyruvate', unit: 'ev', loops: false,
  init: () => ({ u: 0, aerobic: true, pyr: 8, acoa: 0, lac: 0, co2: 0, nad: 4, nadh: 8, n0: 8 }),
  step(s, dt) {
    s.bt += dt;
    if (s.stage === 0 && s.u < 0.05) {
      const o2 = num(s.p, 'oxygen', 1);
      s.aerobic = rand(s) < hill(o2, 0.3, 3) * 1.03;
    }
    const b = s.u;
    s.u += dt * 0.42;
    if (Math.floor(b) !== Math.floor(s.u) && Math.floor(s.u) < 4) setStage(s, s.aerobic ? Math.floor(s.u) : Math.floor(s.u) === 1 ? 1 : 4);
    if (s.u >= 4) {
      s.pyr--;
      if (s.aerobic) { s.acoa++; s.co2++; s.nad--; s.nadh++; } else { s.lac++; s.nadh--; s.nad++; }
      // Con O2 la cadena respiratoria reoxida el NADH; sin él, solo lo hace la lactato deshidrogenasa.
      if (s.aerobic) { s.nadh--; s.nad++; }
      s.u = 0;
      s.stage = 0;
      s.ev++;
      if (s.pyr === 0) { s.done = true; }
    }
  },
  observe: (s) => ({ pyruvate: s.pyr, acetylCoA: s.acoa, lactateMade: s.lac, co2Made: s.co2, nadFree: s.nad }),
  validate: (s) => [...(s.pyr * 3 + s.acoa * 2 + s.co2 + s.lac * 3 !== s.n0 * 3 ? ['CARBON'] : []), ...(s.nad + s.nadh !== 12 ? ['NAD'] : [])],
});

export const KREBS = ['citrateSynthase', 'aconitase', 'idh', 'akgdh', 'scs', 'sdh', 'fumarase', 'mdh'] as const;
/** Carbonos del intermediario que entra en cada paso. */
export const KREBS_C = [4, 6, 6, 5, 4, 4, 4, 4];
export interface KrebsState extends ModelState { k: number; x: number; ang: number; acoa: number; co2: number; nadh: number; fadh2: number; gtp: number; turns: number; c0: number }
export const krebs = defineModel<KrebsState>({
  id: 'krebs', unit: 'ev',
  init: (p) => ({ k: 0, x: 0, ang: 0, acoa: num(p, 'acetylN', 2), co2: 0, nadh: 0, fadh2: 0, gtp: 0, turns: 0, c0: 2 * num(p, 'acetylN', 2) + 4 }),
  step(s, dt) {
    s.bt += dt;
    // Sin NAD+ y FAD oxidados (es decir, sin O2 que reciba los electrones) el ciclo se detiene.
    const o2 = hill(num(s.p, 'oxygen', 1), 0.15, 2) * 1.02;
    const redox = s.k === 2 || s.k === 3 || s.k === 5 || s.k === 7;
    if (s.acoa === 0 && s.k === 0) { s.done = true; s.ev++; return; }
    const d = dt * 0.55 * (redox ? o2 : 1);
    s.x += d;
    s.ang += d;
    if (s.x < 1) return;
    s.x = 0;
    if (s.k === 0) s.acoa--;
    if (s.k === 2 || s.k === 3) { s.co2++; s.nadh++; }
    if (s.k === 4) s.gtp++;
    if (s.k === 5) s.fadh2++;
    if (s.k === 7) { s.nadh++; s.turns++; }
    s.k = (s.k + 1) % 8;
    setStage(s, s.k);
  },
  observe: (s) => ({ acetylCoA: s.acoa, co2Made: s.co2, nadhMade: s.nadh, fadh2Made: s.fadh2, gtpMade: s.gtp, turns: s.turns }),
  validate: (s) => (2 * s.acoa + s.co2 + KREBS_C[s.k] !== s.c0 ? ['CARBON'] : []),
});

// ── Cadena respiratoria y ATP sintasa ────────────────────────────────────────────────────────────────────────────────

/** H+ bombeados por par de electrones; anillo c8 (mitocondria de mamífero): 8 H+ por vuelta y 3 ATP por vuelta. */
export const ETC = { h1: 4, h2: 0, h3: 4, h4: 2, ring: 8, atpPerTurn: 3, cap: 0.16, max: 210 };
export interface EtcState extends ModelState {
  u: number; dp: number; dp0: number; pairs1: number; pairs2: number; pumped: number; synthH: number; leakH: number; o2: number; ang: number; atp: number; ph: number; jH: number; jp: number; jl: number;
}
export const etc = defineModel<EtcState>({
  id: 'etc', unit: 'ev', loops: true,
  init: () => ({ u: 0, dp: 130, dp0: 130, pairs1: 0, pairs2: 0, pumped: 0, synthH: 0, leakH: 0, o2: 0, ang: 0, atp: 0, ph: 0, jH: 0, jp: 0, jl: 0 }),
  step(s, dt) {
    s.bt += dt;
    const n = 5;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const back = clamp(1 - Math.pow(s.dp / ETC.max, 5));
      const ox = hill(num(s.p, 'oxygen', 1), 0.12, 1.5) * (1 + 0.041);
      const j1 = 0.9 * num(s.p, 'nadhSupply', 0.7) * ox * back;
      const j2 = 0.9 * num(s.p, 'fadh2Supply', 0.3) * ox * back;
      s.jp = j1 * (ETC.h1 + ETC.h3 + ETC.h4) + j2 * (ETC.h2 + ETC.h3 + ETC.h4);
      // Por debajo de ~110 mV el gradiente no alcanza para sintetizar ATP: el rotor se detiene.
      s.jH = 0.11 * Math.max(0, s.dp - 110) * hill(num(s.p, 'adp', 0.7), 0.25);
      s.jl = num(s.p, 'protonLeak', 0.05) * 0.09 * s.dp;
      s.dp += (h * (s.jp - s.jH - s.jl)) / ETC.cap;
      s.pairs1 += h * j1;
      s.pairs2 += h * j2;
      s.pumped += h * s.jp;
      s.synthH += h * s.jH;
      s.leakH += h * s.jl;
      s.o2 += (h * (j1 + j2)) / 2;
      s.ang += (h * s.jH * TAU) / ETC.ring;
    }
    const a0 = s.atp;
    s.atp = Math.floor((s.ang / TAU) * ETC.atpPerTurn + 1e-9);
    s.ph += dt * clamp((s.pairs1 + s.pairs2) > 0 ? s.jp / 7 : 0, 0, 1.6);
    if (s.p.mode === 'synthase') {
      if (s.atp !== a0) s.ev++;
      s.stage = Math.floor((s.ang / TAU) * 3) % 3;
    } else {
      s.u += dt * 0.3 * clamp(s.jp / 5, 0, 1.4);
      if (s.u >= 7) s.u -= 7;
      setStage(s, Math.floor(s.u));
    }
  },
  observe: (s) => ({ protonMotive: s.dp, protonsPumped: s.pumped, protonsSynth: s.synthH, protonsLeak: s.leakH, o2Consumed: s.o2, atpMade: s.atp, rotorTurns: s.ang / TAU, protonFlow: s.jH }),
  validate(s) {
    const out: string[] = [];
    if (Math.abs((s.dp - s.dp0) * ETC.cap - (s.pumped - s.synthH - s.leakH)) > 1e-6) out.push('PROTON_BALANCE');
    if (Math.abs(s.ang / TAU - s.synthH / ETC.ring) > 1e-6) out.push('ROTOR');
    if (Math.abs(s.pumped - 10 * s.pairs1 - 6 * s.pairs2) > 1e-6) out.push('PUMP_STOICHIOMETRY');
    return out;
  },
});

// ── Proteínas en acción ──────────────────────────────────────────────────────────────────────────────────────────────

/** Pasos por ciclo, si gastan ATP y en qué paso esperan sin él. */
export const PROTEINS: Record<string, { steps: number; atp: boolean; gate: number }> = {
  nak: { steps: 6, atp: true, gate: 1 },
  channel: { steps: 3, atp: false, gate: -1 },
  receptor: { steps: 4, atp: false, gate: 0 },
  hemoglobin: { steps: 4, atp: false, gate: 0 },
  myosin: { steps: 5, atp: true, gate: 2 },
  kinesin: { steps: 4, atp: true, gate: 0 },
  dynein: { steps: 4, atp: true, gate: 0 },
  aquaporin: { steps: 3, atp: false, gate: -1 },
  glut: { steps: 4, atp: false, gate: 0 },
  enzymeP: { steps: 4, atp: false, gate: 0 },
};
export interface ProteinState extends ModelState { c: number; done1: number; atp: number; move: number }
export const protein = defineModel<ProteinState>({
  id: 'protein', unit: 'ev', loops: true,
  init: () => ({ c: 0, done1: 0, atp: 0, move: 0 }),
  step(s, dt) {
    s.bt += dt;
    const P = PROTEINS[opt(s.p, 'protein', 'nak')] ?? PROTEINS.nak;
    const lig = num(s.p, 'ligand', 0.8);
    const st = Math.floor(s.c) % P.steps;
    let r = 0.85;
    if (P.atp && st === P.gate) r *= hill(num(s.p, 'atpSupply', 1), 0.15, 2) * 1.02;
    if (st === 0) r *= hill(lig, 0.2) * 1.25;
    const b = Math.floor(s.c);
    s.c += dt * r;
    s.move = s.c / P.steps;
    if (Math.floor(s.c) !== b) {
      setStage(s, Math.floor(s.c) % P.steps);
      if (Math.floor(s.c) % P.steps === 0) { s.done1++; if (P.atp) s.atp++; }
    }
  },
  observe(s) {
    const k = opt(s.p, 'protein', 'nak');
    const o: Record<string, number> = { cycles: s.done1, atpUsed: s.atp };
    if (k === 'nak') { o.naMoved = 3 * s.done1; o.kMoved = 2 * s.done1; }
    if (k === 'kinesin' || k === 'dynein') o.distanceNm = 8 * s.done1;
    return o;
  },
});

// ── Mitosis y meiosis ────────────────────────────────────────────────────────────────────────────────────────────────

/** Cromátida: tipo (0 grande, 1 pequeño), origen (0 materno, 1 paterno), origen de cada brazo y destino. */
export interface Chromatid { type: number; par: number; seg: [number, number]; sis: number; pole1: number; pole2: number }
export interface DivisionState extends ModelState { x: number; ch: Chromatid[]; crossed: boolean; error: boolean }
export const MITOSIS_STAGES = 8;
export const MEIOSIS_STAGES = 10;
const DUR = { mitosis: [4, 5, 6, 5, 5, 6, 5, 6], meiosis: [3, 5, 9, 6, 6, 5, 5, 6, 6, 6] };

export const isMeiosis = (s: Readonly<DivisionState>) => opt(s.p, 'division', 'mitosis') === 'meiosis';
/** Célula en la que está cada cromátida y cuántas células hay en la fase actual. */
export function cellOf(s: Readonly<DivisionState>, c: Chromatid): number {
  if (!isMeiosis(s)) return s.stage >= 7 ? c.pole1 : 0;
  return s.stage >= 9 ? c.pole1 * 2 + c.pole2 : s.stage >= 5 ? c.pole1 : 0;
}
export const cellCount = (s: Readonly<DivisionState>) => (isMeiosis(s) ? (s.stage >= 9 ? 4 : s.stage >= 5 ? 2 : 1) : s.stage >= 7 ? 2 : 1);
/** ¿Las cromátidas hermanas siguen unidas por el centrómero? */
export const sistersJoined = (s: Readonly<DivisionState>) => s.stage >= 1 && (isMeiosis(s) ? s.stage < 8 : s.stage < 5);

function enterStage(s: DivisionState): void {
  const mei = isMeiosis(s);
  if (s.stage === 1) s.ch = s.ch.flatMap((c) => [c, { ...c, seg: [...c.seg] as [number, number], sis: 1 }]);
  if (!mei && s.stage === 5) {
    for (const c of s.ch) c.pole1 = c.sis;
    if (s.error) for (const c of s.ch) if (c.type === 0 && c.par === 0) c.pole1 = 0;
  }
  if (mei && s.stage === 3) {
    // Orientación al azar de cada par de homólogos: segregación independiente.
    for (const t of [0, 1]) {
      const flip = rand(s) < 0.5 ? 0 : 1;
      for (const c of s.ch) if (c.type === t) c.pole1 = s.error && t === 0 ? 0 : c.par === flip ? 0 : 1;
    }
  }
  if (mei && s.stage === 7) for (const c of s.ch) c.pole2 = c.sis;
}

export const division = defineModel<DivisionState>({
  id: 'division', unit: 'ev',
  init: (p) => ({
    x: 0, crossed: false, error: flag(p, 'nondisjunction'),
    ch: [0, 1].flatMap((type) => [0, 1].map((par) => ({ type, par, seg: [par, par] as [number, number], sis: 0, pole1: par, pole2: 0 }))),
  }),
  step(s, dt) {
    s.bt += dt;
    const mei = isMeiosis(s);
    const dur = (mei ? DUR.meiosis : DUR.mitosis)[s.stage];
    s.x += dt / dur;
    if (mei && s.stage === 2 && s.x > 0.55 && !s.crossed && flag(s.p, 'crossover', true)) {
      s.crossed = true;
      for (const t of [0, 1]) {
        const a = s.ch.find((c) => c.type === t && c.par === 0 && c.sis === 1)!;
        const b = s.ch.find((c) => c.type === t && c.par === 1 && c.sis === 0)!;
        [a.seg[1], b.seg[1]] = [b.seg[1], a.seg[1]];
      }
      s.ev++;
    }
    if (s.x >= 1) {
      const last = (mei ? MEIOSIS_STAGES : MITOSIS_STAGES) - 1;
      if (s.stage === last) { s.x = 1; s.done = true; s.ev++; return; }
      s.x = 0;
      setStage(s, s.stage + 1);
      enterStage(s);
    }
  },
  observe(s) {
    const inCell = s.ch.filter((c) => cellOf(s, c) === 0);
    const joined = sistersJoined(s);
    const centromeres = joined ? inCell.length / 2 : inCell.length;
    const pairs = new Set(inCell.map((c) => `${c.type}${c.par}`)).size;
    const haploid = isMeiosis(s) && s.stage >= 5;
    return { cells: cellCount(s), chromosomes: centromeres, chromatids: joined ? inCell.length : 0, ploidy: haploid ? 1 : 2, dnaC: inCell.length / 2, homologs: pairs };
  },
  validate(s) {
    const total = s.ch.length;
    if (total !== (s.stage >= 1 ? 8 : 4)) return ['CHROMATID_COUNT'];
    if (s.error) return [];
    const per = new Array(cellCount(s)).fill(0);
    for (const c of s.ch) per[cellOf(s, c)]++;
    return per.every((n) => n === total / cellCount(s)) ? [] : ['SEGREGATION'];
  },
});

// ── Gametogénesis, ciclo ovárico y fecundación ───────────────────────────────────────────────────────────────────────

export interface GametoState extends ModelState { u: number; made: number }
export const gametogenesis = defineModel<GametoState>({
  id: 'gametogenesis', unit: 'd', loops: false,
  init: () => ({ u: 0, made: 0 }),
  step(s, dt) {
    const egg = opt(s.p, 'line', 'sperm') === 'egg';
    // Espermatogénesis ≈ 64–74 días; la ovogénesis se detiene en profase I y en metafase II.
    s.bt += dt * (egg ? 1 : 2.9);
    const wait = egg && Math.floor(s.u) === 1 ? hill(num(s.p, 'lhLevel', 0.7), 0.35, 4) : 1;
    cohort(s, 0.2 * wait * (egg ? 1 : hill(num(s.p, 'fshLevel', 0.7), 0.2) * 1.28), dt, 5, false);
    s.made = s.stage >= 3 ? (egg ? 1 : 4) : 0;
  },
  observe(s) {
    const egg = opt(s.p, 'line', 'sperm') === 'egg';
    return { gametes: s.made, polarBodies: egg ? (s.stage >= 3 ? 2 : s.stage >= 2 ? 1 : 0) : 0, ploidy: s.stage < 2 ? 2 : 1, dnaC: [2, 4, 2, 1, 1][s.stage] };
  },
});

export interface CycleState extends ModelState { day: number; cycles: number; fsh: number; lh: number; e2: number; p4: number; endo: number; fol: number; ph: number }
const bump = (d: number, c: number, w: number) => Math.exp(-Math.pow((d - c) / w, 2));
/** Perfiles esquemáticos (índice relativo al máximo de cada hormona) según el día y el día de ovulación. */
export function cycleHormones(d: number, ov: number) {
  return {
    fsh: 0.25 + 0.35 * bump(d, 3, 4) + 0.45 * bump(d, ov - 0.6, 1.1) - 0.12 * bump(d, ov + 7, 4),
    lh: 0.1 + 0.9 * bump(d, ov - 0.6, 1),
    e2: 0.1 + 0.9 * bump(d, ov - 1.8, 3.2) + 0.5 * bump(d, ov + 7, 4),
    p4: 0.04 + 0.96 * bump(d, ov + 7, 4),
  };
}
export const ovarian = defineModel<CycleState>({
  id: 'ovarian', unit: 'd', loops: true,
  init: () => ({ day: 0, cycles: 0, fsh: 0.5, lh: 0.1, e2: 0.1, p4: 0.04, endo: 6, fol: 4, ph: 0 }),
  step(s, dt) {
    const L = num(s.p, 'cycleLength', 28);
    const h = dt * 0.7;
    s.bt += h;
    s.day += h;
    s.ph += dt;
    if (s.day >= L) { s.day -= L; s.cycles++; s.ev++; }
    const ov = L - 14;
    Object.assign(s, cycleHormones(s.day, ov));
    s.fol = s.day < ov ? 4 + 17 * Math.pow(s.day / ov, 1.6) : 0;
    s.endo = s.day < 5 ? relax(s.endo, 2, 1.6, h) : relax(s.endo, 3 + 6 * s.e2 + 6 * s.p4, 3, h);
    setStage(s, s.day < 5 ? 0 : s.day < ov - 1 ? 1 : s.day < ov + 1 ? 2 : 3);
  },
  observe: (s) => ({ cycleDay: Math.floor(s.day) + 1, fsh: s.fsh, lh: s.lh, estradiol: s.e2, progesterone: s.p4, follicle: s.fol, endometrium: s.endo }),
});

export interface FertState extends ModelState { u: number; cells: number }
export const fertilization = defineModel<FertState>({
  id: 'fertilization', unit: 'h',
  init: () => ({ u: 0, cells: 1 }),
  step(s, dt) {
    s.bt += dt * [1, 0.5, 0.3, 0.3, 3, 6, 6, 8][Math.min(7, Math.floor(s.u))];
    const swim = s.u < 1 ? num(s.p, 'motility', 1) : 1;
    cohort(s, 0.17 * Math.max(0.05, swim), dt, 8, false);
    s.cells = s.stage < 5 ? 1 : s.stage === 5 ? 2 : s.stage === 6 ? 4 : 8;
  },
  observe: (s) => ({ cells: s.cells, ploidy: s.stage < 4 ? 1 : 2 }),
});
