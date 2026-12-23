/** Envoltura común de los modelos del atlas: copia, reinicio, cambio de parámetros y utilidades numéricas. */
import type { BioUnit, ModelAction, ModelState, Observed, Params, ProcessModel } from '../atlas-world/types';

export interface ModelSpec<S extends ModelState> {
  id: string;
  version?: string;
  unit: BioUnit;
  loops?: boolean;
  init(p: Params, base: ModelState): Omit<S, keyof ModelState> & Partial<ModelState>;
  step(s: S, dt: number): void;
  observe(s: Readonly<S>): Observed;
  validate?(s: Readonly<S>): string[];
  act?: Record<string, (s: S) => void>;
}

/** Copia de estado JSON (objetos y arreglos planos; sin clases). */
export function cloneState<T>(v: T): T {
  if (Array.isArray(v)) return v.map(cloneState) as T;
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const k in v) o[k] = cloneState((v as Record<string, unknown>)[k]);
    return o as T;
  }
  return v;
}

export function defineModel<S extends ModelState>(m: ModelSpec<S>): ProcessModel<S> {
  const stepMut = (s: S, dt: number) => {
    if (s.done) return;
    s.t += dt;
    m.step(s, dt);
  };
  return {
    id: m.id,
    version: m.version ?? '1.0.0',
    unit: m.unit,
    loops: m.loops ?? false,
    initialize(parameters, seed) {
      const base: ModelState = { p: { ...parameters }, t: 0, bt: 0, ev: 0, stage: 0, rng: seed | 0, done: false };
      return { ...base, ...m.init(base.p, base) } as unknown as S;
    },
    apply(state: Readonly<S>, action: ModelAction) {
      const s = cloneState(state) as S;
      if (action.type === 'setParam') {
        const { id, value } = action.payload as { id: string; value: number | string | boolean };
        s.p[id] = value;
      } else m.act?.[action.type]?.(s);
      return s;
    },
    step(state, dt) {
      const s = cloneState(state) as S;
      stepMut(s, dt);
      return s;
    },
    stepMut,
    observe: m.observe,
    validate: (s) => m.validate?.(s) ?? [],
  };
}

export const num = (p: Params, k: string, d = 0): number => (typeof p[k] === 'number' ? (p[k] as number) : d);
export const flag = (p: Params, k: string, d = false): boolean => (typeof p[k] === 'boolean' ? (p[k] as boolean) : d);
export const opt = (p: Params, k: string, d = ''): string => (typeof p[k] === 'string' ? (p[k] as string) : d);
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Acercamiento exponencial exacto (estable con cualquier paso). */
export const relax = (x: number, target: number, tau: number, dt: number) => target + (x - target) * Math.exp(-dt / tau);
export const hill = (x: number, k: number, n = 1) => {
  const a = Math.pow(Math.max(0, x), n);
  return a / (a + Math.pow(k, n));
};
export const TAU = Math.PI * 2;

/** Cambia de etapa y lo cuenta como evento biológico. */
export function setStage(s: ModelState, n: number): void {
  if (n !== s.stage) {
    s.stage = n;
    s.ev++;
  }
}

/** Avanza la posición `u` de una cohorte que recorre etapas numeradas; la etapa es su parte entera. */
export function cohort(s: ModelState & { u: number }, rate: number, dt: number, stages: number, loop: boolean): void {
  s.u += rate * dt;
  if (s.u >= stages) {
    if (loop) s.u -= stages;
    else {
      s.u = stages - 1e-6;
      s.done = true;
      s.ev++;
    }
  }
  setStage(s, Math.min(stages - 1, Math.floor(s.u)));
}
