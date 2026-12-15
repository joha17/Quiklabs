/**
 * Solucionador del circuito de F19: análisis nodal modificado (MNA) de una red lineal de resistencias, fuentes de
 * corriente y una fuente de tensión, con eliminación gaussiana y pivoteo parcial. Determinista y puro.
 *
 * - Cada nodo que no es tierra recibe una conductancia mínima (gmin = 1 nS) hacia tierra: un nodo flotante queda en
 *   un valor definido y una punta al aire lee «fuera de rango», sin singularidades.
 * - La fuente del laboratorio trabaja en tensión constante (CV) mientras la corriente no supere su límite; si lo
 *   supera, pasa a corriente constante (CC) con el límite: la protección es una ley física, no una alarma.
 */

export interface REl {
  a: string;
  b: string;
  r: number;
  tag: string;
}
/** Fuente de corriente ideal: `i` (A) sale por `to` hacia el circuito externo y vuelve por `from`. */
export interface IEl {
  from: string;
  to: string;
  i: number;
  tag: string;
}
/** Fuente de tensión ideal: V(p) − V(n) = v. */
export interface VEl {
  p: string;
  n: string;
  v: number;
  tag: string;
}

export interface Netlist {
  ground: string;
  r: REl[];
  i: IEl[];
  v: VEl | null;
}

export interface Solution {
  /** Tensión de cada nodo respecto de tierra (V). */
  V: Record<string, number>;
  /** Corriente que la fuente de tensión entrega por su borne positivo al circuito externo (A). */
  iV: number;
  ok: boolean;
}

export const GMIN = 1e-9;

export function solveNet(net: Netlist): Solution {
  const nodes: string[] = [];
  const idx = new Map<string, number>();
  const node = (n: string) => {
    if (n === net.ground) return -1;
    let k = idx.get(n);
    if (k === undefined) {
      k = nodes.length;
      nodes.push(n);
      idx.set(n, k);
    }
    return k;
  };
  for (const e of net.r) {
    node(e.a);
    node(e.b);
  }
  for (const e of net.i) {
    node(e.from);
    node(e.to);
  }
  if (net.v) {
    node(net.v.p);
    node(net.v.n);
  }
  const n = nodes.length;
  const m = n + (net.v ? 1 : 0);
  if (m === 0) return { V: { [net.ground]: 0 }, iV: 0, ok: true };
  const A: number[][] = Array.from({ length: m }, () => new Array<number>(m + 1).fill(0));
  for (let k = 0; k < n; k++) A[k][k] += GMIN;
  for (const e of net.r) {
    const g = 1 / Math.max(1e-9, e.r);
    const a = node(e.a);
    const b = node(e.b);
    if (a >= 0) A[a][a] += g;
    if (b >= 0) A[b][b] += g;
    if (a >= 0 && b >= 0) {
      A[a][b] -= g;
      A[b][a] -= g;
    }
  }
  for (const e of net.i) {
    const t = node(e.to);
    const f = node(e.from);
    if (t >= 0) A[t][m] += e.i;
    if (f >= 0) A[f][m] -= e.i;
  }
  if (net.v) {
    // Incógnita extra: corriente que entra a la fuente por su borne positivo desde el circuito (= −corriente entregada).
    const p = node(net.v.p);
    const q = node(net.v.n);
    const r = n;
    if (p >= 0) {
      A[p][r] += 1;
      A[r][p] += 1;
    }
    if (q >= 0) {
      A[q][r] -= 1;
      A[r][q] -= 1;
    }
    A[r][m] = net.v.v;
  }
  // Eliminación gaussiana con pivoteo parcial.
  for (let c = 0; c < m; c++) {
    let piv = c;
    let best = Math.abs(A[c][c]);
    for (let r = c + 1; r < m; r++) {
      const v = Math.abs(A[r][c]);
      if (v > best) {
        best = v;
        piv = r;
      }
    }
    if (best < 1e-30) return { V: Object.fromEntries([[net.ground, 0], ...nodes.map((x) => [x, 0])]), iV: 0, ok: false };
    if (piv !== c) [A[c], A[piv]] = [A[piv], A[c]];
    const rowC = A[c];
    const d = rowC[c];
    for (let r = c + 1; r < m; r++) {
      const row = A[r];
      const f = row[c] / d;
      if (f === 0) continue;
      for (let k = c; k <= m; k++) row[k] -= f * rowC[k];
    }
  }
  const x = new Array<number>(m).fill(0);
  for (let r = m - 1; r >= 0; r--) {
    let s = A[r][m];
    for (let k = r + 1; k < m; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  const V: Record<string, number> = { [net.ground]: 0 };
  for (let k = 0; k < n; k++) V[nodes[k]] = x[k];
  return { V, iV: net.v ? -x[n] : 0, ok: x.every((v) => Number.isFinite(v)) };
}

/** Tensión entre dos nodos (V); un nodo ausente vale como tierra flotante (0). */
export const vAcross = (s: Solution, a: string, b: string) => (s.V[a] ?? 0) - (s.V[b] ?? 0);

/** Unión de nodos unidos por conductores (cables, puentes, puntas): para clasificar la topología de medida. */
export class NodeSets {
  private parent = new Map<string, string>();
  find(a: string): string {
    let p = this.parent.get(a) ?? a;
    if (p !== a) {
      p = this.find(p);
      this.parent.set(a, p);
    }
    return p;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
  same(a: string, b: string) {
    return this.find(a) === this.find(b);
  }
}
