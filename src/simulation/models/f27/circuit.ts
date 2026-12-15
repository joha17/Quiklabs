/**
 * Solución EXACTA del lazo RLC serie de F27 (§6: «no utilizar Euler con dt = 0,05 s para oscilaciones kHz»).
 *
 * El lazo es lineal con estado x = (v, i): v = Σ q_k/C_k (tensión total de los capacitores del lazo) e i (corriente
 * del inductor). Con una fuente de Thévenin v_s(t):
 *
 *     dv/dt = K·i            (K = Σ 1/C_k; K = 0 si no hay capacitor)
 *     L di/dt = v_s − R i − v
 *
 * Por tramos con la red fija, x(t) = x_p(t) + e^{At}(x₀ − x_p(0)), con la particular x_p del fasor (senoide) o de la
 * constante (onda cuadrada). La exponencial de A (2 × 2) se escribe con sus autovalores λ₁, λ₂ (reales o complejos
 * conjugados), así que el estado en cualquier instante del tramo es exacto, sin paso numérico.
 *
 * Además, la corriente y la fuente se escriben como SUMAS DE EXPONENCIALES complejas Σ c_k e^{z_k t}; las integrales
 * de sus productos (∫i², ∫v_s i, ∫v_s², ∫i) son cerradas, así que el libro de energía cierra al redondeo.
 */

export interface Cx {
  re: number;
  im: number;
}

export const cx = (re: number, im = 0): Cx => ({ re, im });
export const cAdd = (a: Cx, b: Cx): Cx => ({ re: a.re + b.re, im: a.im + b.im });
export const cSub = (a: Cx, b: Cx): Cx => ({ re: a.re - b.re, im: a.im - b.im });
export const cMul = (a: Cx, b: Cx): Cx => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
export const cScale = (a: Cx, k: number): Cx => ({ re: a.re * k, im: a.im * k });
export const cConj = (a: Cx): Cx => ({ re: a.re, im: -a.im });
export const cAbs = (a: Cx) => Math.hypot(a.re, a.im);
export function cDiv(a: Cx, b: Cx): Cx {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}
export function cExp(z: Cx): Cx {
  const m = Math.exp(z.re);
  return { re: m * Math.cos(z.im), im: m * Math.sin(z.im) };
}

/** Término c·e^{z t}. */
export interface Term {
  c: Cx;
  z: Cx;
}

/** Valor real de Σ c e^{z t}. */
export function evalSum(s: Term[], t: number): number {
  let re = 0;
  for (const k of s) re += cMul(k.c, cExp(cScale(k.z, t))).re;
  return re;
}

/** ∫₀ʰ e^{z t} dt (con su límite h cuando z h → 0). */
function expInt(z: Cx, h: number): Cx {
  const zh = cScale(z, h);
  if (cAbs(zh) < 1e-6) {
    // h (1 + zh/2 + (zh)²/6)
    const zh2 = cMul(zh, zh);
    return cScale(cAdd(cAdd(cx(1), cScale(zh, 0.5)), cScale(zh2, 1 / 6)), h);
  }
  return cDiv(cSub(cExp(zh), cx(1)), z);
}

/** ∫₀ʰ f(t) g(t) dt (parte real) para dos sumas de exponenciales. */
export function intProduct(f: Term[], g: Term[], h: number): number {
  let re = 0;
  for (const a of f) for (const b of g) re += cMul(cMul(a.c, b.c), expInt(cAdd(a.z, b.z), h)).re;
  return re;
}

/** ∫₀ʰ f(t) dt (parte real). */
export function intSum(f: Term[], h: number): number {
  let re = 0;
  for (const a of f) re += cMul(a.c, expInt(a.z, h)).re;
  return re;
}

/** Fuente de Thévenin del tramo: senoide Vp·sin(ω t + θ) (t desde el inicio del tramo) o constante. */
export type LoopSource = { kind: 'sine'; Vp: number; w: number; th: number } | { kind: 'dc'; V: number };

export interface LoopModel {
  /** Resistencia total del lazo (Ω, > 0), inductancia total (H, > 0) y K = Σ 1/C (1/F, ≥ 0). */
  R: number;
  L: number;
  K: number;
  src: LoopSource;
}

export interface LoopState {
  v: number;
  i: number;
}

/** La fuente como suma de exponenciales. */
export function sourceTerms(src: LoopSource): Term[] {
  if (src.kind === 'dc') return src.V === 0 ? [] : [{ c: cx(src.V), z: cx(0) }];
  if (src.Vp === 0) return [];
  // Vp sin(ωt + θ) = Im(Vp e^{jθ} e^{jωt}) = (A e^{jωt} − A* e^{−jωt}) / (2j)
  const A = cScale(cExp(cx(0, src.th)), src.Vp);
  const inv2j = cx(0, -0.5);
  return [
    { c: cMul(A, inv2j), z: cx(0, src.w) },
    { c: cMul(cScale(cConj(A), -1), inv2j), z: cx(0, -src.w) },
  ];
}

/** Solución particular: (v_p, i_p) como sumas de exponenciales. */
function particular(m: LoopModel, x0: LoopState): { v: Term[]; i: Term[] } {
  const s = m.src;
  if (s.kind === 'dc') {
    if (m.K > 0) return { v: [{ c: cx(s.V), z: cx(0) }], i: [] };
    // Sin capacitor: v queda fija (no hay K) y la corriente estacionaria es V/R.
    return { v: x0.v === 0 ? [] : [{ c: cx(x0.v), z: cx(0) }], i: [{ c: cx((s.V - x0.v) / m.R), z: cx(0) }] };
  }
  // Sin capacitor, una v residual (constante) se comporta como una fuente continua más: corriente −v/R.
  const held: Term[] = m.K > 0 || x0.v === 0 ? [] : [{ c: cx(x0.v), z: cx(0) }];
  const heldI: Term[] = m.K > 0 || x0.v === 0 ? [] : [{ c: cx(-x0.v / m.R), z: cx(0) }];
  if (s.Vp === 0) return { v: held, i: heldI };
  // Z = R + jωL + K/(jω); I = Vs/Z; V = K·I/(jω)
  const Z = cAdd(cx(m.R, s.w * m.L), cDiv(cx(m.K), cx(0, s.w)));
  const Vs = cScale(cExp(cx(0, s.th)), s.Vp);
  const I = cDiv(Vs, Z);
  const V = cDiv(cScale(I, m.K), cx(0, s.w));
  const inv2j = cx(0, -0.5);
  const pair = (P: Cx): Term[] => [
    { c: cMul(P, inv2j), z: cx(0, s.w) },
    { c: cMul(cScale(cConj(P), -1), inv2j), z: cx(0, -s.w) },
  ];
  return { v: m.K > 0 ? pair(V) : held, i: [...pair(I), ...heldI] };
}

/** Autovalores de A = [[0, K], [−1/L, −R/L]] estables numéricamente (λ₁ el de menor módulo). */
export function eigenLoop(m: LoopModel): [Cx, Cx] {
  const s = -m.R / (2 * m.L);
  const p = m.K / m.L;
  let disc = s * s - p;
  if (Math.abs(disc) < 1e-9 * s * s) disc = disc >= 0 ? 1e-9 * s * s : -1e-9 * s * s;
  if (disc > 0) {
    const big = s - Math.sqrt(disc);
    const small = p === 0 ? 0 : p / big;
    return [cx(small), cx(big)];
  }
  const nu = Math.sqrt(-disc);
  return [cx(s, nu), cx(s, -nu)];
}

export interface LoopSolution {
  v: Term[];
  i: Term[];
  src: Term[];
  m: LoopModel;
}

/** Solución del tramo como sumas de exponenciales en t (t = 0 al inicio del tramo). */
export function solveLoop(m: LoopModel, x0: LoopState): LoopSolution {
  const P = particular(m, x0);
  const dv = x0.v - evalSum(P.v, 0);
  const di = x0.i - evalSum(P.i, 0);
  const [l1, l2] = eigenLoop(m);
  const dl = cSub(l1, l2);
  // e^{At} d = [e^{λ1 t}(A − λ2 I)d − e^{λ2 t}(A − λ1 I)d]/(λ1 − λ2)
  const rowV = (l: Cx) => cAdd(cScale(l, -dv), cx(m.K * di));
  const rowI = (l: Cx) => cAdd(cx(-dv / m.L - (m.R / m.L) * di), cScale(l, -di));
  const v: Term[] = [...P.v];
  const i: Term[] = [...P.i];
  if (dv !== 0 || di !== 0) {
    v.push({ c: cDiv(rowV(l2), dl), z: l1 }, { c: cScale(cDiv(rowV(l1), dl), -1), z: l2 });
    i.push({ c: cDiv(rowI(l2), dl), z: l1 }, { c: cScale(cDiv(rowI(l1), dl), -1), z: l2 });
  }
  return { v, i, src: sourceTerms(m.src), m };
}

/** Estado en el instante t del tramo. */
export function stateAt(sol: LoopSolution, t: number): LoopState & { vs: number; didt: number } {
  const v = evalSum(sol.v, t);
  const i = evalSum(sol.i, t);
  const vs = evalSum(sol.src, t);
  return { v, i, vs, didt: (vs - sol.m.R * i - v) / sol.m.L };
}

/** Integrales del tramo de duración h: ∫i, ∫i², ∫v_s i, ∫v_s². */
export function segmentIntegrals(sol: LoopSolution, h: number) {
  return {
    q: intSum(sol.i, h),
    i2: intProduct(sol.i, sol.i, h),
    si: intProduct(sol.src, sol.i, h),
    s2: intProduct(sol.src, sol.src, h),
  };
}

/** Amplitud de corriente del régimen estacionario senoidal (A). */
export function steadyCurrentAmp(m: LoopModel): number {
  if (m.src.kind !== 'sine') return m.K > 0 ? 0 : Math.abs(m.src.V / m.R);
  const s = m.src;
  const Z = cAdd(cx(m.R, s.w * m.L), cDiv(cx(m.K), cx(0, s.w)));
  return s.Vp / cAbs(Z);
}
