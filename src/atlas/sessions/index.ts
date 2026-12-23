import { afh01 } from './afh01';
import { afh02 } from './afh02';
import { afh03 } from './afh03';
import { afh04 } from './afh04';
import { afh05 } from './afh05';
import { afh06 } from './afh06';
import { afh07 } from './afh07';
import { afh08 } from './afh08';
import { afh09 } from './afh09';
import { afh10 } from './afh10';
import { afh11 } from './afh11';
import type { AtlasSession } from './define';
import { SCENES } from '../structures';
import { ATLAS_IDS, type AtlasId } from '../../labs/registry';

export type { AtlasSession };
export const SESSIONS: Record<AtlasId, AtlasSession> = { afh01, afh02, afh03, afh04, afh05, afh06, afh07, afh08, afh09, afh10, afh11 };
export const SESSION_IDS = ATLAS_IDS;

const isRoot = (id: string) => SCENES[id].parent === null;

/** Vista de procedencia dentro de una sesión: la que ella declara o la general. */
export function parentOf(session: AtlasId, sceneId: string): string | null {
  const s = SESSIONS[session];
  if (sceneId === s.rootSceneId) return null;
  return s.parents[sceneId] ?? SCENES[sceneId].parent ?? s.rootSceneId;
}

/** Ruta de escala: del cuerpo de la sesión a la vista. Si la vista cuelga de otro sistema, el cuerpo es el de la sesión. */
export function pathTo(session: AtlasId, sceneId: string): string[] {
  const root = SESSIONS[session].rootSceneId;
  const out: string[] = [];
  let at: string | null = sceneId;
  while (at && at !== root && !out.includes(at)) {
    if (isRoot(at) && out.length) break;
    out.unshift(at);
    at = parentOf(session, at);
  }
  return [root, ...out];
}

export interface TreeNode { id: string; children: TreeNode[] }
/** Árbol de vistas de una sesión. Lo que no tiene su procedencia en la sesión cuelga del cuerpo. */
export function sessionTree(session: AtlasId): TreeNode {
  const s = SESSIONS[session];
  const nodes = new Map<string, TreeNode>(s.structureIds.map((id) => [id, { id, children: [] }]));
  const root = nodes.get(s.rootSceneId)!;
  for (const n of nodes.values()) {
    if (n === root) continue;
    let p = parentOf(session, n.id);
    const seen = new Set<string>();
    while (p && !nodes.has(p) && !seen.has(p)) { seen.add(p); p = parentOf(session, p); }
    (nodes.get(p ?? '') ?? root).children.push(n);
  }
  return root;
}
