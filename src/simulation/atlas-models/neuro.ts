/** Señal eléctrica, sinapsis, reflejo, regulación autónoma y sentidos. mV, ms, µA/cm² donde se indica. */
import type { ModelState } from '../atlas-world/types';
import { clamp, cohort, defineModel, flag, hill, lerp, num, opt, relax, setStage, TAU } from './define';
import { rand } from '../core/rng';

// ── Potencial de acción: Hodgkin–Huxley con nodos acoplados ──────────────────────────────────────────────────────────

export const HH = { C: 1, gNa: 120, gK: 36, gL: 0.3, ENa: 50, EK: -77, EL: -54.4 };
export const NODES = 14;
/** Nodo cuya membrana se muestra con detalle. */
export const PROBE = 4;

const vtrap = (x: number, y: number) => (Math.abs(x / y) < 1e-6 ? y * (1 - x / y / 2) : x / (Math.exp(x / y) - 1));
export const hhRates = (v: number) => ({
  am: 0.1 * vtrap(-(v + 40), 10), bm: 4 * Math.exp(-(v + 65) / 18),
  ah: 0.07 * Math.exp(-(v + 65) / 20), bh: 1 / (1 + Math.exp(-(v + 35) / 10)),
  an: 0.01 * vtrap(-(v + 55), 10), bn: 0.125 * Math.exp(-(v + 65) / 80),
});

export interface AxonState extends ModelState {
  V: number[]; m: number[]; h: number[]; n: number[];
  stimAt: number; peak: number[]; first: number; last: number; spikes: number; u: number;
}

export const axon = defineModel<AxonState>({
  id: 'axon', unit: 'ms', loops: true,
  init: () => {
    const f = (x: number) => Array.from({ length: NODES }, () => x);
    return { V: f(-65), m: f(0.053), h: f(0.596), n: f(0.318), stimAt: 1.5, peak: f(-1), first: -1, last: -1, spikes: 0, u: 0 };
  },
  act: { stimulate: (s) => { s.stimAt = s.bt; } },
  step(s, dt) {
    const rate = 2.4;
    const sub = 12;
    const h = (dt * rate) / sub;
    // La mielina aísla el internodo: menos fuga y más corriente que llega al nodo siguiente (acoplamiento mayor).
    const g = lerp(0.55, 5, num(s.p, 'myelin', 1));
    const amp = num(s.p, 'stimulus', 20);
    for (let k = 0; k < sub; k++) {
      const V = [...s.V];
      for (let i = 0; i < NODES; i++) {
        const v = V[i];
        const r = hhRates(v);
        s.m[i] += (h * (r.am * (1 - s.m[i]) - r.bm * s.m[i]));
        s.h[i] += (h * (r.ah * (1 - s.h[i]) - r.bh * s.h[i]));
        s.n[i] += (h * (r.an * (1 - s.n[i]) - r.bn * s.n[i]));
        const iNa = HH.gNa * s.m[i] ** 3 * s.h[i] * (v - HH.ENa);
        const iK = HH.gK * s.n[i] ** 4 * (v - HH.EK);
        const iL = HH.gL * (v - HH.EL);
        const axial = (i > 0 ? g * (V[i - 1] - v) : 0) + (i < NODES - 1 ? g * (V[i + 1] - v) : 0);
        const stim = i < 2 && s.bt >= s.stimAt && s.bt < s.stimAt + 1 ? amp : 0;
        const nv = v + h * (stim - iNa - iK - iL + axial);
        if (v < 0 && nv >= 0) {
          s.peak[i] = s.bt;
          if (i === 2) s.first = s.bt;
          if (i === NODES - 2) { s.last = s.bt; s.spikes++; s.ev++; }
        }
        s.V[i] = nv;
      }
      s.bt += h;
    }
    if (s.bt > s.stimAt + 24) s.stimAt = s.bt;
    if (s.p.mode === 'neuron') {
      const front = s.V.reduce((b, v, i) => (v > -30 ? i : b), -1);
      setStage(s, front < 0 ? (s.bt > s.stimAt && s.bt < s.stimAt + 5 && s.peak[NODES - 2] < s.stimAt ? 1 : 0) : front < 3 ? 2 : front < NODES - 2 ? 3 : 4);
    } else {
      const v = s.V[PROBE];
      const r = hhRates(v);
      const dm = s.m[PROBE];
      setStage(s, v > -50 ? (s.h[PROBE] > 0.15 && dm < 0.97 && s.stage !== 2 ? 1 : 2) : v < -67.5 && s.n[PROBE] > 0.36 ? 3 : v > -61 && r.am > 0 ? (s.stage === 2 ? 2 : 1) : 0);
    }
  },
  observe(s) {
    const i = PROBE;
    const ms = s.last > s.first && s.first >= 0 ? s.last - s.first : 0;
    return {
      membraneV: s.V[i], gNa: HH.gNa * s.m[i] ** 3 * s.h[i], gK: HH.gK * s.n[i] ** 4, naInactivation: 100 * (1 - s.h[i]),
      latency: ms, conductionRel: ms > 0 ? 2.2 / ms : 0, spikes: s.spikes,
    };
  },
  validate: (s) => (s.V.some((v) => v < -95 || v > 65) ? ['VOLTAGE_RANGE'] : []),
});

// ── Sinapsis y unión neuromuscular ───────────────────────────────────────────────────────────────────────────────────

export interface SynapseState extends ModelState {
  cyc: number; ca: number; cleft: number; open: number; psp: number; ves: number[]; released: number; fired: number; pool: number;
}

export const synapse = defineModel<SynapseState>({
  id: 'synapse', unit: 'ms', loops: true,
  init: () => ({ cyc: 0, ca: 0, cleft: 0, open: 0, psp: 0, ves: Array.from({ length: 12 }, () => 0), released: 0, fired: 0, pool: 1 }),
  step(s, dt) {
    const nmj = flag(s.p, 'nmj');
    const freq = num(s.p, 'stimFreq', 1);
    const pr = num(s.p, 'release', 0.6);
    const clear = num(s.p, 'clearance', 1);
    const c0 = Math.floor(s.cyc);
    s.cyc += dt * 0.16 * (0.6 + 0.4 * freq);
    s.bt += dt * 2;
    const x = s.cyc % 1;
    if (Math.floor(s.cyc) !== c0) s.fired = 0;
    s.ca = relax(s.ca, x > 0.14 && x < 0.3 ? 1 : 0, 0.18, dt);
    s.ves.forEach((v, i) => {
      if (v === 0) {
        if (s.ca > 0.35 && x < 0.4 && rand(s) < pr * dt * 2.2 * s.pool * (i < 8 ? 1 : 0.4)) s.ves[i] = 0.001;
      } else {
        const n = v + dt * 0.75;
        if (v < 0.5 && n >= 0.5) {
          s.cleft = Math.min(3, s.cleft + 0.4);
          s.released++;
          s.pool = Math.max(0.15, s.pool - 0.03);
        }
        s.ves[i] = n >= 1 ? 0 : n;
      }
    });
    s.pool = relax(s.pool, 1, 6, dt);
    s.cleft = relax(s.cleft, 0, 0.9 / Math.max(0.1, clear), dt);
    s.open = relax(s.open, hill(s.cleft, 0.6, 1.6), 0.15, dt);
    const inhib = opt(s.p, 'synType', 'exc') === 'inh';
    s.psp = relax(s.psp, s.open * (nmj ? 60 : inhib ? -9 : 16), 0.25, dt);
    if (nmj && s.psp > 22 && !s.fired) { s.fired = 1; s.ev++; }
    setStage(s, x < 0.14 ? 0 : s.ca > 0.35 && s.cleft < 0.25 ? 1 : s.cleft > 0.25 && s.open < 0.45 && x < 0.45 ? 2 : s.open > 0.3 ? 3 : x > 0.35 ? 4 : s.stage);
  },
  observe(s) {
    const rest = flag(s.p, 'nmj') ? -85 : -65;
    return { terminalCa: s.ca, transmitter: s.cleft, receptorsOpen: 100 * s.open, membraneV: rest + s.psp, quanta: s.released };
  },
});

// ── Arco reflejo ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ReflexState extends ModelState { u: number; knee: number; kv: number; lat: number; fired: number }
/** Distancias (m): receptor → médula y médula → músculo. */
const ARC = { aff: 0.55, eff: 0.55, synMs: 1, nmjMs: 1 };

export const reflex = defineModel<ReflexState>({
  id: 'reflex', unit: 'ms',
  init: () => ({ u: 0, knee: 0, kv: 0, lat: 0, fired: 0 }),
  act: { stimulate: (s) => { s.u = 0; s.done = false; s.stage = 0; s.bt = 0; s.fired = 0; } },
  step(s, dt) {
    const vel = num(s.p, 'nerveVelocity', 70);
    const stim = num(s.p, 'tap', 0.7);
    const supra = stim > 0.25;
    s.lat = (ARC.aff / vel) * 1000 + ARC.synMs + (ARC.eff / vel) * 1000 + ARC.nmjMs;
    s.fired = supra ? 1 : 0;
    const dur = [2, (ARC.aff / vel) * 1000, ARC.synMs, (ARC.eff / vel) * 1000 + ARC.nmjMs, 90, 220];
    const st = Math.min(5, Math.floor(s.u));
    const slow = [0.6, 0.35, 0.5, 0.35, 0.7, 0.4][st] * (st === 1 || st === 3 ? vel / 70 : 1);
    s.bt += dt * slow * dur[st];
    const drive = supra && s.u >= 4 && s.u < 4.7 ? clamp((stim - 0.25) / 0.6) * 260 : 0;
    s.kv += dt * (drive - 28 * s.knee * 1 - 5 * s.kv);
    s.knee = clamp(s.knee + dt * s.kv, -0.05, 14);
    if (!supra && s.u >= 1) { s.u = 1; s.done = true; s.ev++; return; }
    s.u += dt * slow;
    if (s.u >= 6) { s.u = 6 - 1e-6; s.done = true; s.ev++; }
    setStage(s, Math.min(5, Math.floor(s.u)));
  },
  observe: (s) => ({ reflexLatency: s.fired ? s.lat : 0, kneeAngle: s.knee * 3.2, response: s.fired ? 100 * clamp((num(s.p, 'tap', 0.7) - 0.25) / 0.6) : 0 }),
});

// ── Regulación autónoma ──────────────────────────────────────────────────────────────────────────────────────────────

export interface AutoState extends ModelState { hr: number; pupil: number; bronchi: number; gut: number; sweat: number; ph: number; s: number; v: number; pulse: number }

export const autonomic = defineModel<AutoState>({
  id: 'autonomic', unit: 's', loops: true,
  init: () => ({ hr: 70, pupil: 4, bronchi: 1, gut: 1, sweat: 0.1, ph: 0, s: 0.3, v: 0.5, pulse: 0 }),
  step(s, dt) {
    s.bt += dt;
    s.s = relax(s.s, num(s.p, 'sympathetic', 0.7), 0.8, dt);
    s.v = relax(s.v, num(s.p, 'parasympathetic', 0.3), 0.5, dt);
    // El ritmo intrínseco del nodo sinusal (~100/min) sube con el tono simpático y baja con el vagal.
    s.hr = relax(s.hr, 100 * (1 + 0.8 * s.s) * (1 - 0.55 * s.v), 1.5, dt);
    s.pupil = relax(s.pupil, clamp(4 + 4 * s.s - 3 * s.v, 1.5, 8), 0.6, dt);
    s.bronchi = relax(s.bronchi, 1 + 0.3 * s.s - 0.25 * s.v, 1, dt);
    s.gut = relax(s.gut, clamp(0.6 + 1.2 * s.v - 0.8 * s.s, 0.05, 2), 2, dt);
    s.sweat = relax(s.sweat, s.s, 1.5, dt);
    s.ph += (dt * s.hr) / 60;
    s.pulse += dt * 0.7;
    const d = s.s - s.v;
    setStage(s, d > 0.2 ? 1 : d < -0.2 ? 2 : 0);
  },
  observe: (s) => ({ heartRateObs: s.hr, pupilMm: s.pupil, airwayRadius: s.bronchi, motility: s.gut, sweatRel: s.sweat }),
});

// ── Visión ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface EyeState extends ModelState { u: number; acc: number; pupil: number; rod: number; cone: number; bleachR: number; bleachC: number; ray: number }
/** Ojo reducido: 58,8 D enfocan el infinito en una retina a 17 mm del plano principal. */
export const EYE = { P0: 58.8, retinaMm: 17 };

export const eye = defineModel<EyeState>({
  id: 'eye', unit: 'ev', loops: true,
  init: () => ({ u: 0, acc: 0, pupil: 3.5, rod: 0, cone: 0, bleachR: 0.2, bleachC: 0.1, ray: 0 }),
  step(s, dt) {
    s.bt += dt;
    const d = num(s.p, 'objectDistance', 1);
    const max = num(s.p, 'accommodation', 8);
    const lux = Math.pow(10, num(s.p, 'light', 2));
    const need = clamp(1 / d, 0, max);
    s.acc = relax(s.acc, flag(s.p, 'autoFocus', true) ? need : num(s.p, 'lensPower', 0), 0.5, dt);
    s.pupil = relax(s.pupil, 2 + 5.5 / (1 + Math.pow(lux / 20, 0.45)), 0.7, dt);
    s.bleachR = relax(s.bleachR, hill(lux, 30), 3, dt);
    s.bleachC = relax(s.bleachC, 0.7 * hill(lux, 20000), 1.5, dt);
    s.rod = relax(s.rod, hill(lux, 0.05) * (1 - s.bleachR), 0.3, dt);
    s.cone = relax(s.cone, hill(lux, 60) * (1 - s.bleachC), 0.2, dt);
    s.ray += dt * 0.8;
    cohort(s, 0.22, dt, 6, true);
  },
  observe(s) {
    const d = num(s.p, 'objectDistance', 1);
    const P = EYE.P0 + s.acc;
    const di = 1000 / (P - 1 / d);
    const err = 1 / d - s.acc;
    return { lensPowerObs: P, imageDistance: di, defocus: err, blur: Math.abs(err) * s.pupil * 0.017 * 1000, pupilMm: s.pupil, rodResponse: 100 * s.rod, coneResponse: 100 * s.cone };
  },
});

// ── Audición ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface EarState extends ModelState { u: number; w: number; defl: number; met: number; rate: number; adapt: number }
/** Función de Greenwood (humano): posición relativa desde el ápice (0) hasta la base (1). */
export const greenwoodPosition = (hz: number) => clamp(Math.log10(hz / 165.4 + 0.88) / 2.1);
export const greenwoodHz = (x: number) => 165.4 * (Math.pow(10, 2.1 * x) - 0.88);

export const ear = defineModel<EarState>({
  id: 'ear', unit: 'ev', loops: true,
  init: () => ({ u: 0, w: 0, defl: 0, met: 0.1, rate: 0, adapt: 0 }),
  step(s, dt) {
    s.bt += dt;
    const f = Math.pow(10, num(s.p, 'toneLog', 3));
    const dB = num(s.p, 'loudness', 60);
    // Oscilación mostrada a cámara lenta: entre 0,6 y 3 ciclos por segundo según el tono.
    s.w += dt * TAU * lerp(0.6, 3, clamp((Math.log10(f) - 1.3) / 3));
    s.defl = Math.sin(s.w) * hill(Math.pow(10, dB / 20), 1000, 0.6);
    s.met = 1 / (1 + Math.exp(-(s.defl * 9 - 1.6)));
    s.adapt = relax(s.adapt, s.met, 2, dt);
    s.rate = relax(s.rate, 250 * hill(Math.pow(10, dB / 20), 1000, 0.7), 0.4, dt);
    cohort(s, 0.25, dt, 6, true);
  },
  observe(s) {
    const f = Math.pow(10, num(s.p, 'toneLog', 3));
    const x = greenwoodPosition(f);
    return { toneHz: f, cochlearPlace: 35 * (1 - x), bundle: s.defl, metOpen: 100 * s.met, firingRate: s.rate };
  },
});

// ── Equilibrio ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface VestState extends ModelState { om: number; ang: number; cup: number; oto: number; vel: number; x: number }

export const vestibular = defineModel<VestState>({
  id: 'vestibular', unit: 's', loops: true,
  init: () => ({ om: 0, ang: 0, cup: 0, oto: 0, vel: 0, x: 0 }),
  step(s, dt) {
    s.bt += dt;
    const c = s.t % 24;
    const goal = c > 2 && c < 14 ? num(s.p, 'spin', 90) : 0;
    const before = s.om;
    s.om += clamp(goal - s.om, -90 * dt, 90 * dt);
    const alpha = (s.om - before) / dt;
    s.ang += (s.om * dt * Math.PI) / 180;
    // La cúpula integra la aceleración y vuelve por elasticidad: señala cambios de giro, no el giro constante.
    s.cup += dt * (alpha / 90 - s.cup / num(s.p, 'cupulaTau', 5));
    s.oto = relax(s.oto, num(s.p, 'linearAccel', 0) / 9.81 + Math.sin((num(s.p, 'tilt', 0) * Math.PI) / 180), 0.3, dt);
    setStage(s, c < 2 ? 0 : c < 3.2 ? 1 : c < 14 ? 2 : c < 15.2 ? 3 : 4);
  },
  observe: (s) => ({ angularVelocity: s.om, cupula: s.cup, canalFiring: 90 * clamp(1 + s.cup * 0.9, 0, 3), otolith: s.oto, otolithFiring: 60 * clamp(1 + s.oto, 0, 3) }),
});

// ── Gusto y olfato ───────────────────────────────────────────────────────────────────────────────────────────────────

export interface ChemState extends ModelState { u: number; act: number[]; adapt: number[]; fire: number[]; drift: number }
export const TASTES = ['sweet', 'salty', 'sour', 'bitter', 'umami'];
/** Constantes de semisaturación relativas: el amargo se detecta con concentraciones mucho menores. */
const TASTE_K = [0.35, 0.3, 0.12, 0.03, 0.2];
/** Afinidad relativa de cuatro tipos de receptor olfativo por dos odorantes: cada olor es un patrón, no un receptor. */
export const ODOR = [[1, 0.1], [0.5, 0.6], [0.05, 1], [0.3, 0.25]];

export const chemosense = defineModel<ChemState>({
  id: 'chemosense', unit: 'ev', loops: true,
  init: (p) => ({ u: 0, act: Array.from({ length: p.mode === 'smell' ? 4 : 5 }, () => 0), adapt: Array.from({ length: 5 }, () => 0), fire: Array.from({ length: 5 }, () => 0), drift: 0 }),
  step(s, dt) {
    s.bt += dt;
    s.drift += dt;
    const smell = s.p.mode === 'smell';
    const q = TASTES.indexOf(opt(s.p, 'tasteType', 'sweet'));
    s.act.forEach((_, i) => {
      const drive = smell
        ? hill(ODOR[i][0] * num(s.p, 'odorA', 0.5) + ODOR[i][1] * num(s.p, 'odorB', 0), 0.3, 1.4)
        : i === q ? hill(num(s.p, 'tasteConc', 0.5), TASTE_K[i], 1.3) : 0;
      s.act[i] = relax(s.act[i], drive, 0.4, dt);
      s.adapt[i] = relax(s.adapt[i], 0.7 * s.act[i], smell ? 7 : 12, dt);
      s.fire[i] = clamp(s.act[i] - s.adapt[i] * 0.8);
    });
    cohort(s, 0.24, dt, 5, true);
  },
  observe(s) {
    const o: Record<string, number> = { receptorAct: 100 * Math.max(...s.act), adaptation: 100 * Math.max(...s.adapt), signalRel: 100 * Math.max(...s.fire) };
    if (s.p.mode === 'smell') s.act.forEach((x, i) => { o[`odorR${i + 1}`] = 100 * x; });
    return o;
  },
});

// ── Sensibilidad somática ────────────────────────────────────────────────────────────────────────────────────────────

export interface SomaState extends ModelState { press: number; dp: number; fire: number[]; ph: number }
/** Separación mínima (mm) que se percibe como dos puntos, por región (valores representativos). */
export const TWO_POINT: Record<string, number> = { finger: 3, palm: 10, forearm: 35, back: 42 };

export const somatic = defineModel<SomaState>({
  id: 'somatic', unit: 'ev', loops: true,
  init: () => ({ press: 0, dp: 0, fire: [0, 0, 0, 0, 0, 0], ph: 0 }),
  step(s, dt) {
    s.bt += dt;
    const c = s.t % 8;
    const goal = c > 1 && c < 5.5 ? num(s.p, 'pressure', 0.5) : 0;
    const before = s.press;
    s.press = relax(s.press, goal, 0.18, dt);
    s.dp = Math.abs(s.press - before) / dt;
    const T = num(s.p, 'temperature', 32);
    const target = [
      s.press, // Merkel: adaptación lenta
      clamp(s.dp * 0.7), // Meissner: cambios
      clamp(s.dp * 1.1), // Pacini: vibración y cambios rápidos
      s.press * 0.7, // Ruffini: estiramiento
      clamp(1 - Math.abs(T - 26) / 14) * (T < 36 ? 1 : 0), // frío
      clamp(1 - Math.abs(T - 42) / 9), // calor
    ];
    s.fire = s.fire.map((x, i) => relax(x, target[i], 0.12, dt));
    s.ph += dt;
    setStage(s, c < 1 ? 0 : c < 1.8 ? 1 : c < 5.5 ? 2 : c < 6.3 ? 3 : 4);
  },
  observe(s) {
    const lim = TWO_POINT[opt(s.p, 'region', 'finger')];
    return {
      merkel: 100 * s.fire[0], meissner: 100 * s.fire[1], pacini: 100 * s.fire[2], ruffini: 100 * s.fire[3], cold: 100 * s.fire[4], warm: 100 * s.fire[5],
      twoPoint: num(s.p, 'separation', 8) >= lim ? 'two' : 'one', threshold: lim,
    };
  },
});
