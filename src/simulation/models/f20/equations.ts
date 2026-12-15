/**
 * Ecuaciones de F20 (§3), todas en SI (V, A, Ω, W):
 * - Serie: R_eq = Σ Rᵢ; paralelo: 1/R_eq = Σ 1/Rᵢ (resistores ideales).
 * - Ley de Ohm V = I·R; divisor de tensión Vᵢ = V·Rᵢ/ΣR; divisor de corriente Iᵢ = I·R_eq/Rᵢ.
 * - Kirchhoff: ΣI que entra = ΣI que sale en cada nodo; ΣΔV = 0 en cada lazo (incluye la fuente).
 * - Potencia: P = V·I = I²R = V²/R; en estado estacionario ideal Σ I²R = V·I de la fuente.
 * - Red de la fuente (§3): R_eq = R1 + (R2 ∥ R3 ∥ R4) + R5 + (R6 ∥ (R7 + R8)). Solo es el oráculo: el dominio resuelve
 *   cualquier cableado por nodos y nunca impone esta fórmula.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Resistencia equivalente en serie (Ω). */
export const series = (...r: number[]) => (r.length && finite(...r) ? r.reduce((s, x) => s + x, 0) : NaN);

/** Resistencia equivalente en paralelo (Ω). */
export const parallel = (...r: number[]) => (r.length && finite(...r) && r.every((x) => x > 0) ? 1 / r.reduce((s, x) => s + 1 / x, 0) : NaN);

/** Corriente por la ley de Ohm (A). */
export const ohmCurrent = (v: number, r: number) => (finite(v, r) && r > 0 ? v / r : NaN);

/** Divisor de tensión: caída en Rᵢ de una cadena serie con fuente V (V). */
export const voltageDivider = (v: number, ri: number, rTotal: number) => (finite(v, ri, rTotal) && rTotal > 0 ? (v * ri) / rTotal : NaN);

/** Divisor de corriente: corriente por la rama Rᵢ de un paralelo con corriente total I (A). */
export const currentDivider = (iTotal: number, ri: number, rEq: number) => (finite(iTotal, ri, rEq) && ri > 0 ? (iTotal * rEq) / ri : NaN);

/** Potencia disipada en un resistor (W). */
export const powerIR = (i: number, r: number) => (finite(i, r) ? i * i * r : NaN);
export const powerVI = (v: number, i: number) => (finite(v, i) ? v * i : NaN);

/** Equivalente de la red mixta de ocho resistores de la fuente (Ω). */
export function mixedNetworkReq(r: { r1: number; r2: number; r3: number; r4: number; r5: number; r6: number; r7: number; r8: number }): number {
  return r.r1 + parallel(r.r2, r.r3, r.r4) + r.r5 + parallel(r.r6, r.r7 + r.r8);
}

/** Solución cerrada de la red mixta con fuente V (corrientes en A, caídas en V). */
export function mixedNetworkSolution(r: { r1: number; r2: number; r3: number; r4: number; r5: number; r6: number; r7: number; r8: number }, v: number) {
  const r234 = parallel(r.r2, r.r3, r.r4);
  const r78 = r.r7 + r.r8;
  const r678 = parallel(r.r6, r78);
  const req = r.r1 + r234 + r.r5 + r678;
  const i = v / req;
  const v234 = i * r234;
  const v678 = i * r678;
  return {
    r234, r78, r678, req, i,
    v1: i * r.r1, v234, v5: i * r.r5, v678,
    i2: v234 / r.r2, i3: v234 / r.r3, i4: v234 / r.r4, i6: v678 / r.r6, i78: v678 / r78,
    v7: (v678 / r78) * r.r7, v8: (v678 / r78) * r.r8,
  };
}

/** Diferencia relativa con signo (%). */
export const relDiff = (x: number, ref: number) => (finite(x, ref) && ref !== 0 ? ((x - ref) / ref) * 100 : NaN);
