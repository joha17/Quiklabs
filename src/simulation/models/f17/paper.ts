/**
 * Papel conductor (§3.4): ∇·(σ∇V) = 0 en una lámina de 50 × 35 cm con los electrodos como condición de Dirichlet y los
 * bordes aislados (∂V/∂n = 0, Neumann). Se resuelve por diferencias finitas conservativas (conductividad de cara
 * media) con sobrerrelajación sucesiva (SOR) en una malla de 0,5 cm. La ecuación es lineal: se resuelve UNA vez la
 * solución normalizada φ (0 en el electrodo izquierdo, 1 en el derecho) por configuración de frontera, y el potencial
 * real es V = V_L + (V_R − V_L)·φ. No representa el campo de cargas puntuales en el espacio libre (F17-E14): las
 * fronteras del papel cambian las líneas.
 *
 * Determinista: misma configuración ⇒ misma malla (iteraciones y orden de barrido fijos). La caché vive fuera del
 * mundo y no forma parte del estado serializable.
 */
export interface PaperConfig {
  kind: 'point' | 'bar';
  L: { px: number; py: number };
  R: { px: number; py: number };
  sigmaGrad: number;
  w: number;
  h: number;
  step: number;
}

export interface PaperSolution {
  nx: number;
  ny: number;
  step: number;
  phi: Float64Array;
  iterations: number;
  /** Nodos de cada electrodo (índices de la malla). */
  left: number[];
  right: number[];
}

/** Radio del electrodo puntual y semilargo de la barra (cm). */
export const POINT_R_CM = 1;
export const BAR_HALF_CM = 10;

const cache = new Map<string, PaperSolution>();
const keyOf = (c: PaperConfig) => `${c.kind}|${c.L.px},${c.L.py}|${c.R.px},${c.R.py}|${c.sigmaGrad}|${c.w}x${c.h}@${c.step}`;

/** Nodos de la malla que toca un electrodo centrado en (px, py). */
export function electrodeNodes(kind: 'point' | 'bar', px: number, py: number, nx: number, ny: number, step: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = i * step;
      const y = j * step;
      const inside = kind === 'point' ? Math.hypot(x - px, y - py) <= POINT_R_CM + 1e-6 : Math.abs(x - px) <= step / 2 + 1e-6 && Math.abs(y - py) <= BAR_HALF_CM + 1e-6;
      if (inside) out.push(j * nx + i);
    }
  }
  // Un electrodo siempre toca al menos el nodo más cercano.
  if (!out.length) {
    const i = Math.max(0, Math.min(nx - 1, Math.round(px / step)));
    const j = Math.max(0, Math.min(ny - 1, Math.round(py / step)));
    out.push(j * nx + i);
  }
  return out;
}

export function solvePaper(c: PaperConfig): PaperSolution {
  const k = keyOf(c);
  const hit = cache.get(k);
  if (hit) return hit;
  const nx = Math.round(c.w / c.step) + 1;
  const ny = Math.round(c.h / c.step) + 1;
  const n = nx * ny;
  const phi = new Float64Array(n);
  const fixed = new Int8Array(n);
  const left = electrodeNodes(c.kind, c.L.px, c.L.py, nx, ny, c.step);
  const right = electrodeNodes(c.kind, c.R.px, c.R.py, nx, ny, c.step);
  // Si los dos electrodos se tocan, el papel queda en cortocircuito: todo al potencial común (φ = 0).
  const shorted = left.some((i) => right.includes(i));
  for (const i of left) fixed[i] = 1;
  for (const i of right) {
    fixed[i] = 1;
    phi[i] = shorted ? 0 : 1;
  }
  // Conductividad por columna: σ(x) = 1 + g·x/W.
  const sig = (i: number) => 1 + c.sigmaGrad * ((i * c.step) / c.w);
  // Arranque: interpolación lineal entre los centros de los electrodos (acelera la convergencia).
  const x0 = Math.min(c.L.px, c.R.px);
  const x1 = Math.max(c.L.px, c.R.px);
  const leftIsLow = c.L.px <= c.R.px;
  if (!shorted) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const id = j * nx + i;
        if (fixed[id]) continue;
        const x = i * c.step;
        const u = x1 > x0 ? Math.max(0, Math.min(1, (x - x0) / (x1 - x0))) : 0.5;
        phi[id] = leftIsLow ? u : 1 - u;
      }
    }
  }
  const omega = 1.9;
  let it = 0;
  for (; it < 6000; it++) {
    let maxD = 0;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const id = j * nx + i;
        if (fixed[id]) continue;
        // Caras con su conductividad media; los bordes aislados no tienen cara (Neumann).
        let sw = 0;
        let s = 0;
        const sc = sig(i);
        if (i > 0) {
          const a = (sc + sig(i - 1)) / 2;
          sw += a;
          s += a * phi[id - 1];
        }
        if (i < nx - 1) {
          const a = (sc + sig(i + 1)) / 2;
          sw += a;
          s += a * phi[id + 1];
        }
        if (j > 0) {
          sw += sc;
          s += sc * phi[id - nx];
        }
        if (j < ny - 1) {
          sw += sc;
          s += sc * phi[id + nx];
        }
        const next = phi[id] + omega * (s / sw - phi[id]);
        const d = Math.abs(next - phi[id]);
        if (d > maxD) maxD = d;
        phi[id] = next;
      }
    }
    if (maxD < 1e-9) break;
  }
  const sol: PaperSolution = { nx, ny, step: c.step, phi, iterations: it, left, right };
  if (cache.size > 24) cache.delete(cache.keys().next().value as string);
  cache.set(k, sol);
  return sol;
}

/** φ interpolada (bilineal) en (px, py) cm; NaN fuera del papel. */
export function phiAt(s: PaperSolution, px: number, py: number): number {
  const W = (s.nx - 1) * s.step;
  const H = (s.ny - 1) * s.step;
  if (!(px >= 0 && px <= W && py >= 0 && py <= H)) return NaN;
  const fx = px / s.step;
  const fy = py / s.step;
  const i = Math.min(s.nx - 2, Math.floor(fx));
  const j = Math.min(s.ny - 2, Math.floor(fy));
  const u = fx - i;
  const v = fy - j;
  const a = s.phi[j * s.nx + i];
  const b = s.phi[j * s.nx + i + 1];
  const c = s.phi[(j + 1) * s.nx + i];
  const d = s.phi[(j + 1) * s.nx + i + 1];
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}
