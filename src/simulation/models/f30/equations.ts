/**
 * Ecuaciones de F30 (§3), todas en SI salvo que el nombre diga otra cosa:
 * - Rendija simple (Fraunhofer): I(θ) = I₀ [sen β / β]², β = π a sen θ / λ; mínimos en a sen θ = m λ (m ≠ 0).
 * - Doble rendija: I(θ) ∝ cos²(π d sen θ / λ)·[sen β / β]² (rendijas idénticas, coherentes).
 * - Interfranja con ángulos pequeños: Δy ≈ λ D / d.
 * - Geometría exacta: y = D tan θ; nunca se sustituye por y ≈ D θ a ángulos grandes.
 * - Número de Fresnel N_F = W²/(λ D) con W el ancho total de la abertura: si N_F es pequeño vale Fraunhofer; si no,
 *   el campo se calcula con las integrales de Fresnel C(u), S(u) (aproximación paraxial de Fresnel–Kirchhoff).
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** sen(x)/x con el límite 1 en 0. */
export const sinc = (x: number) => (Math.abs(x) < 1e-8 ? 1 - (x * x) / 6 : Math.sin(x) / x);

/** Ángulo θ (rad) de un punto a `y` metros del eje sobre una pantalla a `D` metros: y = D tan θ (exacto). */
export const angleOf = (y: number, D: number) => (finite(y, D) && D > 0 ? Math.atan2(y, D) : NaN);

/** sen θ exacto de un punto de la pantalla (y, D en las mismas unidades). */
export const sinOf = (y: number, D: number) => (finite(y, D) && D > 0 ? y / Math.hypot(y, D) : NaN);

/** Intensidad relativa de una rendija simple de ancho a (m) a λ (m) en la dirección sen θ. */
export const singleSlitRel = (a: number, lambda: number, s: number) => (finite(a, lambda, s) && lambda > 0 ? sinc((Math.PI * a * s) / lambda) ** 2 : NaN);

/** Intensidad relativa de la doble rendija (ancho a, separación d entre centros). */
export const doubleSlitRel = (a: number, d: number, lambda: number, s: number) =>
  finite(a, d, lambda, s) && lambda > 0 ? Math.cos((Math.PI * d * s) / lambda) ** 2 * sinc((Math.PI * a * s) / lambda) ** 2 : NaN;

/** Posición exacta (m) del mínimo de orden m de una rendija de ancho a: sen θ = m λ / a, y = D tan θ. NaN si no existe. */
export function singleMinY(m: number, a: number, lambda: number, D: number): number {
  if (!finite(m, a, lambda, D) || a <= 0 || m === 0) return NaN;
  const s = (m * lambda) / a;
  if (Math.abs(s) >= 1) return NaN;
  return D * Math.tan(Math.asin(s));
}

/** Posición paraxial (m) del mínimo de orden m: y ≈ m λ D / a (solo válida a ángulos pequeños). */
export const singleMinYParaxial = (m: number, a: number, lambda: number, D: number) => (finite(m, a, lambda, D) && a > 0 ? (m * lambda * D) / a : NaN);

/** Posición exacta (m) del máximo de orden n de la doble rendija: d sen θ = n λ. */
export function doubleMaxY(n: number, d: number, lambda: number, D: number): number {
  if (!finite(n, d, lambda, D) || d <= 0) return NaN;
  const s = (n * lambda) / d;
  if (Math.abs(s) >= 1) return NaN;
  return D * Math.tan(Math.asin(s));
}

/** Interfranja con ángulos pequeños (m): Δy ≈ λ D / d. */
export const fringeSpacing = (lambda: number, D: number, d: number) => (finite(lambda, D, d) && d > 0 ? (lambda * D) / d : NaN);

/** Ancho de rendija (m) a partir de la semidistancia y entre los mínimos ±m a una distancia D (geometría exacta). */
export function widthFromMinimum(m: number, y: number, D: number, lambda: number): number {
  const s = sinOf(y, D);
  return finite(s, m, lambda) && s !== 0 ? (m * lambda) / s : NaN;
}

/** Separación entre rendijas (m) a partir de la semidistancia y entre los máximos ±n (geometría exacta). */
export const separationFromMaximum = (n: number, y: number, D: number, lambda: number) => widthFromMinimum(n, y, D, lambda);

/** Longitud de onda (m) a partir de la separación d y la semidistancia y entre los máximos ±n (geometría exacta). */
export function lambdaFromMaximum(n: number, y: number, D: number, d: number): number {
  const s = sinOf(y, D);
  return finite(s, n, d) && n !== 0 ? (d * s) / n : NaN;
}

/** Número de Fresnel de una abertura de ancho total W (m) a distancia D (m). */
export const fresnelNumber = (W: number, lambda: number, D: number) => (finite(W, lambda, D) && lambda > 0 && D > 0 ? (W * W) / (lambda * D) : NaN);

/**
 * Integrales de Fresnel C(x) = ∫₀ˣ cos(πt²/2) dt y S(x) = ∫₀ˣ sen(πt²/2) dt: serie de potencias para |x| ≤ 1,5 y
 * fracción continua compleja (Lentz modificado) por encima; error < 1e-12 (Numerical Recipes, §6.9).
 */
export function fresnelCS(x: number): { C: number; S: number } {
  const EPS = 1e-13;
  const MAXIT = 200;
  const FPMIN = 1e-300;
  const ax = Math.abs(x);
  let C: number;
  let S: number;
  if (!Number.isFinite(x)) return { C: Math.sign(x) * 0.5 || NaN, S: Math.sign(x) * 0.5 || NaN };
  if (ax < 1e-150) {
    S = 0;
    C = ax;
  } else if (ax <= 1.5) {
    let sum = 0;
    let sums = 0;
    let sumc = ax;
    let sign = 1;
    const fact = (Math.PI / 2) * ax * ax;
    let odd = true;
    let term = ax;
    let n = 3;
    for (let k = 1; k <= MAXIT; k++) {
      term *= fact / k;
      sum += (sign * term) / n;
      const test = Math.abs(sum) * EPS;
      if (odd) {
        sign = -sign;
        sums = sum;
        sum = sumc;
      } else {
        sumc = sum;
        sum = sums;
      }
      if (term < test) break;
      odd = !odd;
      n += 2;
    }
    S = sums;
    C = sumc;
  } else {
    const pix2 = Math.PI * ax * ax;
    // Aritmética compleja mínima: [re, im].
    let bRe = 1;
    const bIm = -pix2;
    let ccRe = 1 / FPMIN;
    let ccIm = 0;
    let den = bRe * bRe + bIm * bIm;
    let dRe = bRe / den;
    let dIm = -bIm / den;
    let hRe = dRe;
    let hIm = dIm;
    let n = -1;
    for (let k = 2; k <= MAXIT; k++) {
      n += 2;
      const a = -n * (n + 1);
      bRe += 4;
      // d = 1 / (a·d + b)
      const tRe = a * dRe + bRe;
      const tIm = a * dIm + bIm;
      den = tRe * tRe + tIm * tIm;
      dRe = tRe / den;
      dIm = -tIm / den;
      // cc = b + a / cc
      den = ccRe * ccRe + ccIm * ccIm;
      ccRe = bRe + (a * ccRe) / den;
      ccIm = bIm - (a * ccIm) / den;
      // del = cc·d
      const delRe = ccRe * dRe - ccIm * dIm;
      const delIm = ccRe * dIm + ccIm * dRe;
      const nhRe = hRe * delRe - hIm * delIm;
      const nhIm = hRe * delIm + hIm * delRe;
      hRe = nhRe;
      hIm = nhIm;
      if (Math.abs(delRe - 1) + Math.abs(delIm) < EPS) break;
    }
    // h = (ax − i ax)·h
    const h2Re = ax * hRe + ax * hIm;
    const h2Im = ax * hIm - ax * hRe;
    // cs = (½ + ½i)·(1 − e^{iπx²/2}·h)
    const eRe = Math.cos(0.5 * pix2);
    const eIm = Math.sin(0.5 * pix2);
    const pRe = 1 - (eRe * h2Re - eIm * h2Im);
    const pIm = -(eRe * h2Im + eIm * h2Re);
    C = 0.5 * pRe - 0.5 * pIm;
    S = 0.5 * pIm + 0.5 * pRe;
  }
  if (x < 0) {
    C = -C;
    S = -S;
  }
  return { C, S };
}

/** Una rendija de la máscara: centro c y ancho a (m), amplitud de iluminación A (adimensional). */
export interface SlitSpec {
  c: number;
  a: number;
  A: number;
}

/**
 * Campo complejo relativo U(y) sobre la pantalla para una máscara de rendijas iluminada por una onda plana de amplitud
 * unidad (|U|² es la irradiancia relativa a la incidente). `y` y `D` en m; `sinTilt` es el seno del ángulo de incidencia.
 * - 'FRAUNHOFER': U = cos^{3/2}θ·Σ A·(a/√(λD))·sinc(π a s/λ)·e^{−i2π c s/λ}, s = sen θ − sen α (θ exacto de y = D tan θ).
 * - 'FRESNEL': U = Σ A·(1/√2)·[ΔC + iΔS] con u = √(2/(λD))·(borde − y + D tan α) (paraxial).
 */
export function slitField(slits: SlitSpec[], lambda: number, D: number, y: number, sinTilt: number, regime: 'FRAUNHOFER' | 'FRESNEL'): { re: number; im: number } {
  let re = 0;
  let im = 0;
  if (regime === 'FRAUNHOFER') {
    const r = Math.hypot(y, D);
    const s = y / r - sinTilt;
    // cos^{3/2} θ: la irradiancia sobre una pantalla plana es |U(s)|²·cos³θ (ds/dy = cos³θ / D), así ∫ dy conserva Σ a.
    const k = (D / r) ** 1.5 / Math.sqrt(lambda * D);
    for (const sl of slits) {
      if (!(sl.a > 0) || !(sl.A > 0)) continue;
      const amp = sl.A * sl.a * k * sinc((Math.PI * sl.a * s) / lambda);
      const ph = (-2 * Math.PI * sl.c * s) / lambda;
      re += amp * Math.cos(ph);
      im += amp * Math.sin(ph);
    }
    return { re, im };
  }
  const q = Math.sqrt(2 / (lambda * D));
  const yc = y - D * Math.tan(Math.asin(Math.max(-0.99, Math.min(0.99, sinTilt))));
  for (const sl of slits) {
    if (!(sl.a > 0) || !(sl.A > 0)) continue;
    const f1 = fresnelCS(q * (sl.c - sl.a / 2 - yc));
    const f2 = fresnelCS(q * (sl.c + sl.a / 2 - yc));
    re += (sl.A * (f2.C - f1.C)) / Math.SQRT2;
    im += (sl.A * (f2.S - f1.S)) / Math.SQRT2;
  }
  return { re, im };
}

/** Irradiancia relativa |U|² (ver `slitField`). */
export function slitIrradiance(slits: SlitSpec[], lambda: number, D: number, y: number, sinTilt: number, regime: 'FRAUNHOFER' | 'FRESNEL'): number {
  const u = slitField(slits, lambda, D, y, sinTilt, regime);
  return u.re * u.re + u.im * u.im;
}

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a); diferencia relativa con signo (%). */
export { linearFit, relDiff } from '../f13/equations';
