/**
 * Arranque de la demostración de la práctica F15 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F15Lab3D } from '../../../engine/f15/F15Lab3D';
import { t } from '../../i18n';
import { useF15 } from '../store';
import { DemoDirectorF15 } from './director';
import { buildDemoScriptF15 } from './script';

let active: DemoDirectorF15 | null = null;

export function activeDemoF15(): DemoDirectorF15 | null {
  return active;
}

export function launchDemoF15(lab: F15Lab3D): () => void {
  const st = useF15.getState;
  const steps = buildDemoScriptF15({
    notebook: (on, tab) => useF15.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF15(lab, steps, {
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
