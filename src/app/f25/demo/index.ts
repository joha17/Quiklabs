/**
 * Arranque de la demostración de la práctica F25 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F25Lab3D } from '../../../engine/f25/F25Lab3D';
import { t } from '../../i18n';
import { useF25 } from '../store';
import { DemoDirectorF25 } from './director';
import { buildDemoScriptF25 } from './script';

let active: DemoDirectorF25 | null = null;

export function activeDemoF25(): DemoDirectorF25 | null {
  return active;
}

export function launchDemoF25(lab: F25Lab3D): () => void {
  const st = useF25.getState;
  const steps = buildDemoScriptF25({
    notebook: (on, tab) => useF25.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF25(lab, steps, {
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
