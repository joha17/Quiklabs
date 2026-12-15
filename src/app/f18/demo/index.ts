/**
 * Arranque de la demostración de la práctica F18 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F18Lab3D } from '../../../engine/f18/F18Lab3D';
import { t } from '../../i18n';
import { useF18 } from '../store';
import { DemoDirectorF18 } from './director';
import { buildDemoScriptF18 } from './script';

let active: DemoDirectorF18 | null = null;

export function activeDemoF18(): DemoDirectorF18 | null {
  return active;
}

export function launchDemoF18(lab: F18Lab3D): () => void {
  const st = useF18.getState;
  const steps = buildDemoScriptF18({
    notebook: (on, tab) => useF18.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF18(lab, steps, {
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
