/** Mezcla dos estados consecutivos para dibujar entre pasos: solo cantidades continuas, nunca conteos ni etapas. */
import type { ModelState } from '../../simulation/atlas-world/types';

const DISCRETE = new Set(['stage', 'ev', 'rng', 'done', 'k', 'phase', 'mode', 'leg', 'sub', 'i']);

function mix(a: number, b: number, t: number): number {
  if (Number.isInteger(a) && Number.isInteger(b)) return b;
  // Un salto hacia atrás es el reinicio de un ciclo, no un retroceso.
  if (a - b > 0.6 * Math.abs(a) && a > 0.3) return b;
  return a + (b - a) * t;
}

export function blend(prev: ModelState | null, cur: ModelState | null, t: number): ModelState | null {
  if (!cur || !prev || t >= 1 || prev === cur) return cur;
  const out: Record<string, unknown> = { ...cur };
  for (const k in cur) {
    if (DISCRETE.has(k)) continue;
    const a = prev[k];
    const b = cur[k];
    if (typeof b === 'number' && typeof a === 'number') out[k] = mix(a, b, t);
    else if (Array.isArray(b) && Array.isArray(a) && a.length === b.length && typeof b[0] === 'number') out[k] = b.map((x, i) => mix(a[i], x, t));
  }
  if (cur.sub && typeof cur.sub === 'object' && prev.subId === cur.subId) out.sub = blend(prev.sub as ModelState, cur.sub as ModelState, t);
  return out as ModelState;
}
