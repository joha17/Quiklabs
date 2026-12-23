/** Contrato de una sesión del atlas: navegación libre, sin entregas ni notas. */
import { PROCESSES, type AtlasId } from '../processes';

export interface AtlasSession {
  id: AtlasId;
  code: string;
  /** Grupo del menú que se abre al entrar. */
  group: string;
  rootSceneId: string;
  /** Vistas del árbol, con la raíz primero. */
  structureIds: string[];
  processIds: string[];
  parents: Record<string, string>;
  freeNavigation: true;
  requiresSubmission: false;
  graded: false;
}

export function defineSession(d: { id: AtlasId; code: string; group: string; rootSceneId: string; scenes: string; parents: Record<string, string> }): AtlasSession {
  const processIds = Object.keys(PROCESSES).filter((p) => PROCESSES[p].sessions.includes(d.id));
  const scenes = new Set([d.rootSceneId, ...d.scenes.split(' '), ...processIds.flatMap((p) => PROCESSES[p].legs ?? [PROCESSES[p].scene])]);
  return { id: d.id, code: d.code, group: d.group, rootSceneId: d.rootSceneId, structureIds: [...scenes], processIds, parents: d.parents, freeNavigation: true, requiresSubmission: false, graded: false };
}
