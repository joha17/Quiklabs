/**
 * Solucionador de redes de corriente directa por análisis nodal modificado (MNA), puro y determinista (§3, §6):
 * - Incógnitas: tensión de cada nodo (respecto del nodo de referencia) y corriente de cada fuente de tensión ideal.
 * - Resistores (y todo lo que se comporta como uno: puentes, amperímetros, voltímetros, contactos) aportan su
 *   conductancia; las fuentes de corriente, su corriente al vector independiente.
 * - KCL en cada nodo por construcción (G·v = i) y KVL en cada lazo porque las tensiones son potenciales de nodo.
 * - Estabilidad: un nodo flotante (sin camino a la referencia) haría singular la matriz; se agrega gmin = 1e-12 S de
 *   cada nodo a la referencia (como SPICE) y se informa qué nodos quedaron conectados solo por gmin (`floating`).
 *   Un pivote nulo con gmin (fuentes de tensión en lazo, p. ej. dos ideales en paralelo) marca `singular`.
 * No conoce la protoboard: recibe nodos con nombre y elementos entre ellos.
 */

export type CircuitElement =
  | { id: string; kind: 'R'; a: string; b: string; r: number }
  | { id: string; kind: 'V'; a: string; b: string; v: number }
  | { id: string; kind: 'I'; a: string; b: string; i: number };

export interface CircuitSolution {
  /** Tensión de cada nodo (V) respecto de `ground`. */
  v: Record<string, number>;
  /** Corriente de cada elemento de `a` a `b` por dentro del elemento (A). En una fuente V: la que sale por `a` hacia el circuito es −i. */
  i: Record<string, number>;
  ground: string;
  /** Nodos sin camino conductor a la referencia (solo gmin). */
  floating: string[];
  singular: boolean;
}

export const GMIN = 1e-12;

/** Componentes conexas por elementos conductores (R, V); las fuentes de corriente no conectan. */
export function components(nodes: string[], els: CircuitElement[]): string[][] {
  const parent = new Map<string, string>(nodes.map((n) => [n, n]));
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let y = x;
    while (parent.get(y) !== r) {
      const nx = parent.get(y)!;
      parent.set(y, r);
      y = nx;
    }
    return r;
  };
  for (const e of els) {
    if (e.kind === 'I') continue;
    if (e.kind === 'R' && !(e.r < 1e15)) continue;
    const ra = find(e.a);
    const rb = find(e.b);
    if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
  }
  const groups = new Map<string, string[]>();
  for (const n of nodes) {
    const r = find(n);
    groups.set(r, [...(groups.get(r) ?? []), n]);
  }
  return [...groups.values()];
}

/**
 * Resuelve la red. `ground` es el nodo de referencia (0 V); si no se da, el primero en orden alfabético. Los nodos se
 * ordenan para que el resultado no dependa del orden de los elementos.
 */
export function solveCircuit(els: CircuitElement[], ground?: string): CircuitSolution {
  const set = new Set<string>();
  for (const e of els) {
    set.add(e.a);
    set.add(e.b);
  }
  const nodes = [...set].sort();
  const gnd = ground && set.has(ground) ? ground : (nodes[0] ?? 'gnd');
  const idx = new Map<string, number>();
  for (const n of nodes) if (n !== gnd) idx.set(n, idx.size);
  const vs = els.filter((e) => e.kind === 'V');
  const N = idx.size;
  const M = N + vs.length;
  const A: number[][] = Array.from({ length: M }, () => new Array<number>(M).fill(0));
  const z = new Array<number>(M).fill(0);
  const ix = (n: string) => (n === gnd ? -1 : idx.get(n)!);
  for (let k = 0; k < N; k++) A[k][k] += GMIN;
  vs.forEach((e, k) => {
    const row = N + k;
    const a = ix(e.a);
    const b = ix(e.b);
    // Corriente de la fuente: sale de `a` por dentro hacia `b`… se define entrando por `a` (convención MNA).
    if (a >= 0) {
      A[a][row] += 1;
      A[row][a] += 1;
    }
    if (b >= 0) {
      A[b][row] -= 1;
      A[row][b] -= 1;
    }
    z[row] = (e as { v: number }).v;
  });
  for (const e of els) {
    const a = ix(e.a);
    const b = ix(e.b);
    if (e.kind === 'R') {
      if (!(e.r < 1e15) || !(e.r > 0)) continue;
      const g = 1 / e.r;
      if (a >= 0) A[a][a] += g;
      if (b >= 0) A[b][b] += g;
      if (a >= 0 && b >= 0) {
        A[a][b] -= g;
        A[b][a] -= g;
      }
    } else if (e.kind === 'I') {
      // Corriente i de a → b por dentro del elemento: sale del nodo a, entra al nodo b.
      if (a >= 0) z[a] -= e.i;
      if (b >= 0) z[b] += e.i;
    }
  }
  const { x, singular } = gauss(A, z);
  const v: Record<string, number> = { [gnd]: 0 };
  for (const [n, k] of idx) v[n] = x[k] ?? 0;
  const i: Record<string, number> = {};
  for (const e of els) {
    if (e.kind === 'R') i[e.id] = e.r > 0 && e.r < 1e15 ? (v[e.a] - v[e.b]) / e.r : 0;
    else if (e.kind === 'I') i[e.id] = e.i;
  }
  // En MNA la incógnita es la corriente que entra al elemento por `a`: dentro de la fuente fluye de a a b.
  vs.forEach((e, k) => {
    i[e.id] = x[N + k] ?? 0;
  });
  const comps = components(nodes, els);
  const floating = comps.filter((c) => !c.includes(gnd)).flat().sort();
  return { v, i, ground: gnd, floating, singular };
}

/** Eliminación gaussiana con pivoteo parcial (sistema denso pequeño). */
function gauss(A0: number[][], b0: number[]): { x: number[]; singular: boolean } {
  const n = b0.length;
  const A = A0.map((r) => r.slice());
  const b = b0.slice();
  let singular = false;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-30) {
      singular = true;
      continue;
    }
    if (p !== c) {
      [A[p], A[c]] = [A[c], A[p]];
      [b[p], b[c]] = [b[c], b[p]];
    }
    const piv = A[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / piv;
      if (f === 0) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    if (Math.abs(A[r][r]) < 1e-30) {
      x[r] = 0;
      continue;
    }
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return { x, singular };
}

/** Resistencia equivalente entre `a` y `b` (Ω): inyecta 1 A con una fuente de corriente y lee la tensión. ∞ si no hay camino. */
export function equivalentResistance(els: CircuitElement[], a: string, b: string): number {
  const passive = els.filter((e) => e.kind === 'R');
  const sol = solveCircuit([...passive, { id: '__probe', kind: 'I', a: b, b: a, i: 1 }], b);
  if (sol.floating.includes(a)) return Infinity;
  return sol.v[a] - sol.v[b];
}

/** Residuo de KCL en cada nodo (A): suma de corrientes que salen. Debería ser 0 salvo el redondeo y gmin. */
export function kclResiduals(els: CircuitElement[], sol: CircuitSolution): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of els) {
    const ii = sol.i[e.id] ?? 0;
    out[e.a] = (out[e.a] ?? 0) + ii;
    out[e.b] = (out[e.b] ?? 0) - ii;
  }
  return out;
}

/** Potencia absorbida por cada elemento (W): positiva en las cargas, negativa en las fuentes que entregan. */
export function elementPower(els: CircuitElement[], sol: CircuitSolution): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of els) out[e.id] = (sol.v[e.a] - sol.v[e.b]) * (sol.i[e.id] ?? 0);
  return out;
}
