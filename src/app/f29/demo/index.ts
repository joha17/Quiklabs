/**
 * Arranque de la demostración de la práctica F29 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F29Lab3D } from '../../../engine/f29/F29Lab3D';
import { t } from '../../i18n';
import { useF29 } from '../store';
import { DemoDirectorF29 } from './director';
import { buildDemoScriptF29 } from './script';

let active: DemoDirectorF29 | null = null;

export function activeDemoF29(): DemoDirectorF29 | null {
  return active;
}

export function launchDemoF29(lab: F29Lab3D): () => void {
  const st = useF29.getState;
  const steps = buildDemoScriptF29({
    notebook: (on, tab) => useF29.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF29(lab, steps, {
    onStep: (i) => st().setDemo({ index: i, total: steps.length, key: steps[i].key, part: steps[i].part, note: null }),
    onNote: (note) => st().setDemo({ note }),
    onDone: () => {
      st().select(null);
      st().setDemo({ done: true, note: null });
    },
    dispatch: (cmd) => st().dispatch(cmd),
    select: (id) => st().select(id),
    t: (key, opts) => t(key, opts),
  });
  lab.locked = true;
  lab.onFrame = d.tick;
  d.setSpeed(st().demo?.speed ?? 1);
  active = d;
  void d.run();
  return () => {
    d.stop();
    lab.locked = false;
    if (active === d) active = null;
  };
}
