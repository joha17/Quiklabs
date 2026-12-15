/**
 * Arranque de la demostración de la práctica F19 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F19Lab3D } from '../../../engine/f19/F19Lab3D';
import { t } from '../../i18n';
import { useF19 } from '../store';
import { DemoDirectorF19 } from './director';
import { buildDemoScriptF19 } from './script';

let active: DemoDirectorF19 | null = null;

export function activeDemoF19(): DemoDirectorF19 | null {
  return active;
}

export function launchDemoF19(lab: F19Lab3D): () => void {
  const st = useF19.getState;
  const steps = buildDemoScriptF19({
    notebook: (on, tab) => useF19.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF19(lab, steps, {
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
