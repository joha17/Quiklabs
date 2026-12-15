/**
 * Espectros y respuestas espectrales de F28. Todo es un MODELO DECLARADO con procedencia (§3, §7 `sourceModel`):
 * - Sol: espectro SINTÉTICO «QL-SOL-SINT v1.0»: cuerpo negro de 5772 K (temperatura efectiva IAU 2015) con líneas de
 *   Fraunhofer en sus longitudes de onda tabuladas en aire (Moore, Minnaert y Houtgast, 1966; NIST ASD) modeladas como
 *   gaussianas de ancho equivalente aproximado; AM1.5 añade extinción Rayleigh (τ ≈ 0,0088 λ⁻⁴·⁰⁵, λ en µm), aerosol
 *   (τ = 0,1 (λ/0,5 µm)⁻¹·³) y las bandas teluricas O₂ A y B y H₂O. NO es la tabla ASTM G173 ni una medición.
 * - Lámpara espectral de mercurio: líneas visibles de Hg I (NIST ASD) con intensidades relativas hipotéticas.
 * - Ojo: V(λ) fotópica aproximada por una gaussiana (1,019·e^(−285,4 (λ_µm − 0,559)²)), suficiente para un modelo docente.
 * - Detector de silicio: respuesta relativa hipotética (máxima cerca de 880 nm).
 * - Filtros de color: transmitancias T(λ) hipotéticas (rojo de paso largo, verde y azul de banda).
 * Unidades: λ en nm en la interfaz de estas funciones; temperaturas en K.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));
const C2 = 1.4388e-2; // m·K

/** Procedencia del espectro solar sintético (se muestra en la etiqueta del simulador). */
export const SOLAR_MODEL = { id: 'QL-SOL-SINT', version: '1.0', date: '2026-12-15', teff: 5772, status: 'hypothetical' as const };

/** Forma de Planck relativa (sin constantes) en λ (nm) y T (K). */
export function planckShape(lambdaNm: number, T: number): number {
  if (!finite(lambdaNm, T) || lambdaNm <= 0 || T <= 0) return 0;
  const l = lambdaNm * 1e-9;
  const x = C2 / (l * T);
  if (x > 700) return 0;
  return 1 / (l ** 5 * Math.expm1(x));
}

/** Integral de la forma de Planck sobre todo el espectro: (T/c₂)⁴ π⁴/15 (misma escala que `planckShape`, λ en m). */
export const planckTotal = (T: number) => (T / C2) ** 4 * (Math.PI ** 4 / 15);

/** Sensibilidad fotópica aproximada V(λ). */
export function photopic(lambdaNm: number): number {
  if (!finite(lambdaNm)) return 0;
  const u = lambdaNm / 1000 - 0.559;
  return lambdaNm < 360 || lambdaNm > 830 ? 0 : Math.min(1, 1.019 * Math.exp(-285.4 * u * u));
}

/** Respuesta relativa del fotodiodo de silicio del espectrómetro (0 fuera de 320–1100 nm). */
export function siliconResponse(lambdaNm: number): number {
  if (!finite(lambdaNm) || lambdaNm < 320 || lambdaNm > 1100) return 0;
  return 0.15 + 0.85 * Math.exp(-(((lambdaNm - 880) / 350) ** 2));
}

/** Integración por trapecios de f(λ) entre a y b (nm) con paso h. */
export function integrate(f: (l: number) => number, a = 360, b = 830, h = 1): number {
  let s = 0;
  const n = Math.max(1, Math.round((b - a) / h));
  const dh = (b - a) / n;
  for (let i = 0; i <= n; i++) s += (i === 0 || i === n ? 0.5 : 1) * f(a + i * dh);
  return s * dh;
}

/** Eficacia luminosa de la radiación de un cuerpo negro a T (lm/W): 683·∫V·B/∫B. */
export function blackbodyEfficacy(T: number): number {
  if (!finite(T) || T <= 0) return NaN;
  const num = integrate((l) => photopic(l) * planckShape(l, T)) * 1e-9;
  return (683 * num) / planckTotal(T);
}

// ─────────────────────────── Filtros ───────────────────────────

export type FilterColor = 'red' | 'green' | 'blue';
export const FILTERS: FilterColor[] = ['red', 'green', 'blue'];

/** Transmitancia espectral del filtro (0–1). `peak` escala el máximo (filtros con pérdidas, S10). */
export function filterT(color: FilterColor, lambdaNm: number, peak = 1): number {
  if (!finite(lambdaNm)) return 0;
  let t: number;
  if (color === 'red') t = 0.88 / (1 + Math.exp(-(lambdaNm - 600) / 8));
  else if (color === 'green') t = 0.72 * Math.exp(-0.5 * ((lambdaNm - 530) / 30) ** 2);
  else t = 0.65 * Math.exp(-0.5 * ((lambdaNm - 455) / 28) ** 2) + 0.03 / (1 + Math.exp(-(lambdaNm - 700) / 10));
  return Math.max(0, Math.min(1, t * peak));
}

/** Transmitancia luminosa del filtro para un cuerpo negro a T: ∫V·T·B / ∫V·B. */
export function filterVisualT(color: FilterColor, T: number, peak = 1): number {
  const num = integrate((l) => photopic(l) * filterT(color, l, peak) * planckShape(l, T));
  const den = integrate((l) => photopic(l) * planckShape(l, T));
  return den > 0 ? num / den : NaN;
}

/** Fracción de la potencia radiante (todo el espectro) que transmite el filtro (para el radiómetro). */
export function filterRadiantT(color: FilterColor, T: number, peak = 1): number {
  const num = integrate((l) => filterT(color, l, peak) * planckShape(l, T), 300, 3000, 5) * 1e-9;
  return num / planckTotal(T);
}

// ─────────────────────────── Líneas ───────────────────────────

export interface SpectralLine {
  id: string;
  /** Longitud de onda en aire (nm). */
  nm: number;
  /** Intensidad relativa (emisión) o profundidad (absorción). */
  k: number;
  /** Ancho gaussiano σ (nm) de una línea de absorción. */
  sigma?: number;
}

/** Líneas visibles de Hg I (NIST ASD, en aire); intensidades relativas hipotéticas, normalizadas a la verde. */
export const HG_LINES: SpectralLine[] = [
  { id: 'hg405', nm: 404.656, k: 0.45 },
  { id: 'hg436', nm: 435.833, k: 0.8 },
  { id: 'hg546', nm: 546.074, k: 1 },
  { id: 'hg577', nm: 576.96, k: 0.36 },
  { id: 'hg579', nm: 579.066, k: 0.38 },
];

/** Línea de calibración de la red (verde del mercurio). */
export const HG_GREEN_NM = 546.074;

/**
 * Líneas de Fraunhofer (aire) con profundidad y ancho que dan aproximadamente su ancho equivalente; las teluricas
 * (`tell: true`) solo aparecen con atmósfera (AM1.5 o el filtro sin rótulo).
 */
export const FRAUNHOFER: Array<SpectralLine & { tell?: boolean }> = [
  { id: 'K', nm: 393.366, k: 0.85, sigma: 0.7 },
  { id: 'H', nm: 396.847, k: 0.85, sigma: 0.6 },
  { id: 'Hd', nm: 410.174, k: 0.6, sigma: 0.15 },
  { id: 'Hg', nm: 434.047, k: 0.65, sigma: 0.17 },
  { id: 'Hb', nm: 486.134, k: 0.82, sigma: 0.18 },
  { id: 'b2', nm: 517.27, k: 0.6, sigma: 0.05 },
  { id: 'b1', nm: 518.362, k: 0.65, sigma: 0.06 },
  { id: 'E', nm: 527.039, k: 0.45, sigma: 0.05 },
  { id: 'D2', nm: 588.995, k: 0.75, sigma: 0.04 },
  { id: 'D1', nm: 589.592, k: 0.64, sigma: 0.035 },
  { id: 'Ha', nm: 656.281, k: 0.8, sigma: 0.2 },
  { id: 'B', nm: 686.719, k: 0.55, sigma: 0.6, tell: true },
  { id: 'A', nm: 759.37, k: 0.7, sigma: 1.2, tell: true },
];

/**
 * Líneas que el estudiante puede identificar (λ de tabla en aire, nm). Na D y Mg b se dan como el centro del doblete,
 * que el espectrómetro no separa con la rendija de la ruta.
 */
export const LINE_TABLE: Record<string, number> = {
  K: 393.37, H: 396.85, Hd: 410.17, Hg: 434.05, Hb: 486.13, b: 517.8, E: 527.04, D: 589.3, Ha: 656.28, B: 686.72, A: 759.37,
};
export const LINE_IDS = Object.keys(LINE_TABLE);

/** Línea identificable a la que pertenece una línea del modelo. */
export const lineGroup = (id: string) => (id === 'D1' || id === 'D2' ? 'D' : id === 'b1' || id === 'b2' ? 'b' : id);

// ─────────────────────────── Fuente solar ───────────────────────────

export type AtmProfile = 'AM0' | 'AM15' | 'X';

/** Transmisión atmosférica del continuo (sin bandas): Rayleigh + aerosol para la masa de aire. */
export function atmContinuum(lambdaNm: number, airmass: number): number {
  const um = lambdaNm / 1000;
  const tauR = 0.0088 * um ** -4.05;
  const tauA = 0.1 * (um / 0.5) ** -1.3;
  return Math.exp(-airmass * (tauR + tauA));
}

/** Banda de vapor de agua (sin rótulo: ancha y profunda) cerca de 940 nm. */
const waterBand = (l: number, depth: number) => 1 - depth * Math.exp(-0.5 * ((l - 940) / 18) ** 2);

/** Masa de aire de cada perfil (el filtro sin rótulo «X» aplica una atmósfera desconocida). */
export const AIRMASS: Record<AtmProfile, number> = { AM0: 0, AM15: 1.5, X: 2.6 };

/**
 * Espectro solar relativo convolucionado con el instrumento: continuo × (1 − Σ líneas ensanchadas). `sigmaInst` es el
 * ancho gaussiano del instrumento (nm): cada línea de ancho σ y profundidad k se ensancha a √(σ² + σᵢ²) conservando su
 * ancho equivalente.
 */
export function solarRelative(lambdaNm: number, profile: AtmProfile, sigmaInst: number): number {
  if (!finite(lambdaNm, sigmaInst) || lambdaNm < 300 || lambdaNm > 1100) return 0;
  const T = SOLAR_MODEL.teff;
  const norm = planckShape(550, T);
  let c = planckShape(lambdaNm, T) / norm;
  const am = AIRMASS[profile];
  if (am > 0) c *= atmContinuum(lambdaNm, am) / atmContinuum(550, am) * waterBand(lambdaNm, profile === 'X' ? 0.9 : 0.6);
  let absorb = 0;
  for (const ln of FRAUNHOFER) {
    if (ln.tell && am === 0) continue;
    const s = ln.sigma ?? 0.1;
    const se = Math.hypot(s, sigmaInst);
    const k = ln.tell ? ln.k * Math.min(1, am / 1.5) : ln.k;
    absorb += k * (s / se) * Math.exp(-0.5 * ((lambdaNm - ln.nm) / se) ** 2);
  }
  return c * Math.max(0, 1 - absorb);
}

/** Irradiancia solar total fuera de la atmósfera a 1 UA (W/m², constante solar; Kopp y Lean, 2011). */
export const SOLAR_CONSTANT = 1361;
