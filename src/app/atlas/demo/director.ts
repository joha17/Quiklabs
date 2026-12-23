/**
 * Demostración: recorre una sesión con las mismas acciones que usa la persona (abrir vista, proceso, seleccionar). Se
 * detiene en cuanto alguien toca la pantalla o el teclado.
 */
import { MENU, PROCESSES } from '../../../atlas/processes';
import { SESSIONS, pathTo } from '../../../atlas/sessions';
import { SCENES } from '../../../atlas/structures';
import type { AtlasId } from '../../../labs/registry';
import { useAtlas } from '../store';
import { processName, sceneName, stagesOf, u } from '../texts';

export type DemoStep = { kind: 'scene'; id: string } | { kind: 'process'; id: string };

/** Cuerpo, camino hasta la vista más profunda y tres procesos del grupo de la sesión. */
export function demoSteps(session: AtlasId): DemoStep[] {
  const s = SESSIONS[session];
  const deep = [...s.structureIds].map((id) => pathTo(session, id)).sort((a, b) => b.length - a.length)[0];
  const items = MENU.find((g) => g.group === s.group)!.items.filter((p) => s.processIds.includes(p));
  const steps: DemoStep[] = deep.map((id) => ({ kind: 'scene', id }));
  for (const id of [items[0], items[Math.floor(items.length / 2)], items[items.length - 1]]) if (!steps.some((x) => x.id === id)) steps.push({ kind: 'process', id });
  steps.push({ kind: 'scene', id: s.rootSceneId });
  return steps;
}

const SCENE_MS = 4200;
const PROCESS_MS = 15_000;

export function startDemo(): () => void {
  const st = useAtlas.getState;
  const steps = demoSteps(st().sessionId);
  let i = -1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watch: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    clearInterval(watch);
    st().setPlaying(false);
    st().set({ demo: null });
  };
  const next = () => {
    clearInterval(watch);
    const step = steps[++i];
    if (!step || stopped) {
      if (!stopped) st().toast('info', u('demoEnd'));
      return stop();
    }
    const caption = (text: string) => st().set({ demo: { step: i + 1, total: steps.length, caption: text } });
    if (step.kind === 'scene') {
      const from = st().sceneId;
      const via = Object.entries(SCENES[from].enter).find(([, to]) => to === step.id)?.[0] ?? null;
      st().openScene(step.id, { direction: SCENES[step.id].parent === null ? 'out' : 'in', via });
      caption(sceneName(step.id));
      timer = setTimeout(next, SCENE_MS);
    } else {
      st().openProcess(step.id);
      const say = () => {
        const w = st().runtime.world;
        const stage = w.model && w.processId ? stagesOf(w.processId, w.params)[w.model.stage] : undefined;
        caption([processName(step.id), stage?.d].filter(Boolean).join(': '));
      };
      say();
      watch = setInterval(say, 500);
      timer = setTimeout(next, PROCESSES[step.id].fixed?.stops ? PROCESS_MS * 1.4 : PROCESS_MS);
    }
  };
  next();
  return stop;
}
