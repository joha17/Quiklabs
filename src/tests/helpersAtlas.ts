import { PROCESSES } from '../atlas/processes';
import type { AtlasWorld, Params } from '../simulation/atlas-world/types';
import { createWorld, dispatch, observe, stepWorld } from '../simulation/atlas-world/world';
import type { AtlasCommand } from '../simulation/atlas-world/commands';

export const PROCESS_IDS = Object.keys(PROCESSES);

export function cmd(w: AtlasWorld, c: AtlasCommand): AtlasWorld {
  const r = dispatch(w, c);
  if (!r.ok) throw new Error(`${JSON.stringify(c)} → ${r.code}`);
  return r.world;
}
export const open = (processId: string, params?: Params, seed = 7): AtlasWorld => cmd(createWorld(seed), { type: 'openProcess', processId, params });
/** Avanza `s` segundos de reproducción. */
export const play = (w: AtlasWorld, s: number): AtlasWorld => stepWorld(w, Math.round(s * 20));
export const read = (w: AtlasWorld): Record<string, any> => Object.fromEntries(observe(w).map((r) => [r.id, r.value]));
export const after = (id: string, s: number, params?: Params) => read(play(open(id, params), s));
