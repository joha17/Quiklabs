/** Reutiliza las formas del cuerpo de referencia en las vistas de órgano: misma anatomía en las dos escalas. */
import { ORGANS, TUBES } from '../../../atlas/anatomy';
import { RELIEF } from './bodyModel';
import type { Kit, MeshOpts } from './kit';

export function organ(k: Kit, id: string, part: string, o: MeshOpts & { color?: number; cell?: number } = {}): void {
  const g = ORGANS.find((x) => x.id === id)!;
  k.blob(part, { add: g.add, cut: g.cut, blend: g.blend, cutBlend: 0.5, relief: g.relief && g.relief !== 'dome' ? RELIEF[g.relief] : undefined }, o.color ?? g.color, { stripes: g.stripes?.f, stripeAxis: g.stripes?.axis, ...o, cell: o.cell ?? (g.cell ?? 0.4) * 0.75 });
}
export function tubesOf(k: Kit, id: string, part: string, o: MeshOpts & { color?: number; pick?: (i: number) => boolean; radial?: number; hit?: boolean } = {}): void {
  const t = TUBES.find((x) => x.id === id)!;
  k.tubes(part, t.list.filter((_, i) => o.pick?.(i) ?? true).map((l) => ({ pts: l.pts, r: l.haustra ? (u: number) => l.r * (0.86 + 0.16 * Math.abs(Math.sin(u * l.haustra! * Math.PI))) : (u: number) => l.r + ((l.r2 ?? l.r) - l.r) * u })), o.color ?? t.color, o);
}
