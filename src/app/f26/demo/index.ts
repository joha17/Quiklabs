/**
 * Arranque de la demostración de la práctica F26 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F26Lab3D } from '../../../engine/f26/F26Lab3D';
import { t } from '../../i18n';
import { useF26 } from '../store';
import { DemoDirectorF26 } from './director';
import { buildDemoScriptF26 } from './script';

let active: DemoDirectorF26 | null = null;

export function activeDemoF26(): DemoDirectorF26 | null {
  return active;
}

export function launchDemoF26(lab: F26Lab3D): () => void {
  const st = useF26.getState;
  const steps = buildDemoScriptF26({
    notebook: (on, tab) => useF26.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF26(lab, steps, {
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
