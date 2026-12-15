/**
 * Arranque de la demostración de la práctica F22 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F22Lab3D } from '../../../engine/f22/F22Lab3D';
import { t } from '../../i18n';
import { useF22 } from '../store';
import { DemoDirectorF22 } from './director';
import { buildDemoScriptF22 } from './script';

let active: DemoDirectorF22 | null = null;

export function activeDemoF22(): DemoDirectorF22 | null {
  return active;
}

export function launchDemoF22(lab: F22Lab3D): () => void {
  const st = useF22.getState;
  const steps = buildDemoScriptF22({
    notebook: (on, tab) => useF22.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF22(lab, steps, {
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
