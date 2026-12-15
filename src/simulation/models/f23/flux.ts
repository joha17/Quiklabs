/**
 * Flujo enlazado entre un imán cilíndrico y una bobina coaxial (F23 §3, hipótesis declarada):
 *
 * - El imán (magnetización uniforme a lo largo de su eje) se representa con K dipolos puntuales iguales, m/K cada uno,
 *   repartidos en el punto medio de K tramos de su largo. Es el modelo «cadena de dipolos»; con K = 16 el flujo por una
 *   espira de radio ≥ 1,5 veces el del imán difiere < 0,5 % del de la lámina de corriente equivalente.
 * - El flujo de un dipolo axial m por una espira coaxial de radio a a la distancia axial z es exacto:
 *     Φ(z) = μ₀ m a² / (2 (a² + z²)^{3/2}).
 * - La bobina reparte N vueltas uniformemente en su largo ℓ y en su radio [r₁, r₂]. El largo se integra en forma
 *   cerrada (∫ a²/(a²+u²)^{3/2} du = u/√(a²+u²)) y el radio con Gauss–Legendre: es la integral numérica sobre la
 *   superficie real del devanado que pide §3.
 *
 * Λ(s) = Σ_k Σ_j w_j · (μ₀ m_k N / 2ℓ) · [g_j(s_k + ℓ/2) − g_j(s_k − ℓ/2)],   g_j(u) = u/√(a_j² + u²),
 * con s la posición del centro del imán menos la del centro de la bobina (m) y s_k = s − u_k. La derivada dΛ/ds se
 * obtiene derivando cada término (h_j(u) = a_j²/(a_j²+u²)^{3/2}), sin diferencias finitas.
 * Signos: Λ > 0 con el norte del imán y la normal de la bobina hacia +x.
 */

export interface FluxGeometry {
  /** Momento del imán (A·m²), largo (m) y número de dipolos de la cadena. */
  m: number;
  magnetLen: number;
  dipoles: number;
  /** Bobina: vueltas, radio interior y exterior, largo (m). */
  N: number;
  r1: number;
  r2: number;
  len: number;
  /** Nodos de Gauss en el radio. */
  radialNodes: number;
  mu0: number;
}

/** Nodos y pesos de Gauss–Legendre en [−1, 1] (n = 1…6). */
const GL: Record<number, { x: number[]; w: number[] }> = {
  1: { x: [0], w: [2] },
  2: { x: [-0.5773502691896257, 0.5773502691896257], w: [1, 1] },
  3: { x: [-0.7745966692414834, 0, 0.7745966692414834], w: [0.5555555555555556, 0.8888888888888888, 0.5555555555555556] },
  4: { x: [-0.8611363115940526, -0.3399810435848563, 0.3399810435848563, 0.8611363115940526], w: [0.3478548451374538, 0.6521451548625461, 0.6521451548625461, 0.3478548451374538] },
  5: {
    x: [-0.906179845938664, -0.5384693101056831, 0, 0.5384693101056831, 0.906179845938664],
    w: [0.2369268850561891, 0.4786286704993665, 0.5688888888888889, 0.4786286704993665, 0.2369268850561891],
  },
  6: {
    x: [-0.932469514203152, -0.6612093864662645, -0.2386191860831969, 0.2386191860831969, 0.6612093864662645, 0.932469514203152],
    w: [0.1713244923791704, 0.3607615730481386, 0.4679139345726910, 0.4679139345726910, 0.3607615730481386, 0.1713244923791704],
  },
};

interface Prepared {
  a2: number[];
  w: number[];
  u: number[];
  k: number;
  half: number;
}

const cache = new Map<string, Prepared>();

function prepare(g: FluxGeometry): Prepared {
  const key = `${g.magnetLen}|${g.dipoles}|${g.r1}|${g.r2}|${g.len}|${g.radialNodes}`;
  let p = cache.get(key);
  if (p) return p;
  const n = Math.max(1, Math.min(6, Math.round(g.radialNodes)));
  const q = GL[n];
  const a2: number[] = [];
  const w: number[] = [];
  for (let j = 0; j < n; j++) {
    const a = (g.r1 + g.r2) / 2 + ((g.r2 - g.r1) / 2) * q.x[j];
    a2.push(a * a);
    w.push(q.w[j] / 2);
  }
  const K = Math.max(1, Math.round(g.dipoles));
  const u = Array.from({ length: K }, (_, k) => -g.magnetLen / 2 + ((k + 0.5) * g.magnetLen) / K);
  p = { a2, w, u, k: K, half: g.len / 2 };
  if (cache.size > 64) cache.clear();
  cache.set(key, p);
  return p;
}

/** Λ (Wb) y dΛ/ds (Wb/m) con el imán a s (m) del centro de la bobina, ambas orientaciones hacia +x. */
export function linkage(g: FluxGeometry, s: number): { lambda: number; dlds: number } {
  if (!Number.isFinite(s) || g.len <= 0 || g.r2 <= 0) return { lambda: 0, dlds: 0 };
  const p = prepare(g);
  const c = (g.mu0 * (g.m / p.k) * g.N) / (2 * g.len);
  let lam = 0;
  let der = 0;
  for (let k = 0; k < p.k; k++) {
    const sk = s - p.u[k];
    const up = sk + p.half;
    const um = sk - p.half;
    for (let j = 0; j < p.a2.length; j++) {
      const a2 = p.a2[j];
      const qp = a2 + up * up;
      const qm = a2 + um * um;
      const sp = Math.sqrt(qp);
      const sm = Math.sqrt(qm);
      lam += p.w[j] * (up / sp - um / sm);
      der += p.w[j] * (a2 / (qp * sp) - a2 / (qm * sm));
    }
  }
  return { lambda: c * lam, dlds: c * der };
}

/** Flujo de un dipolo axial por una espira coaxial (Wb), forma cerrada (prueba de referencia). */
export const dipoleLoopFlux = (mu0: number, m: number, a: number, z: number) => (mu0 * m * a * a) / (2 * Math.pow(a * a + z * z, 1.5));

/**
 * Flujo de un dipolo axial por un disco de radio a, integrando numéricamente Bz sobre la superficie (anillos y
 * puntos medios). Sirve para comprobar la forma cerrada y el refinamiento de malla (§8).
 */
export function dipoleDiskFluxNumeric(mu0: number, m: number, a: number, z: number, rings: number): number {
  let phi = 0;
  const dr = a / rings;
  for (let i = 0; i < rings; i++) {
    const r = (i + 0.5) * dr;
    const R2 = r * r + z * z;
    const R = Math.sqrt(R2);
    // Campo axial de un dipolo m x̂ en (r, z): Bz = μ₀ m (3z² − R²) / (4π R⁵).
    const bz = (mu0 * m * (3 * z * z - R2)) / (4 * Math.PI * R2 * R2 * R);
    phi += bz * 2 * Math.PI * r * dr;
  }
  return phi;
}

/** Λ máximo (imán centrado) de una geometría (Wb). */
export const lambdaMax = (g: FluxGeometry) => linkage(g, 0).lambda;
