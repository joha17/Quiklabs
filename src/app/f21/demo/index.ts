/**
 * Arranque de la demostración de la práctica F21 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F21Lab3D } from '../../../engine/f21/F21Lab3D';
import { t } from '../../i18n';
import { useF21 } from '../store';
import { DemoDirectorF21 } from './director';
import { buildDemoScriptF21 } from './script';

let active: DemoDirectorF21 | null = null;

export function activeDemoF21(): DemoDirectorF21 | null {
  return active;
}

export function launchDemoF21(lab: F21Lab3D): () => void {
  const st = useF21.getState;
  const steps = buildDemoScriptF21({
    notebook: (on, tab) => useF21.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF21(lab, steps, {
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
