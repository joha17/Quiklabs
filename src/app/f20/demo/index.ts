/**
 * Arranque de la demostración de la práctica F20 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F20Lab3D } from '../../../engine/f20/F20Lab3D';
import { t } from '../../i18n';
import { useF20 } from '../store';
import { DemoDirectorF20 } from './director';
import { buildDemoScriptF20 } from './script';

let active: DemoDirectorF20 | null = null;

export function activeDemoF20(): DemoDirectorF20 | null {
  return active;
}

export function launchDemoF20(lab: F20Lab3D): () => void {
  const st = useF20.getState;
  const steps = buildDemoScriptF20({
    notebook: (on, tab) => useF20.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF20(lab, steps, {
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
