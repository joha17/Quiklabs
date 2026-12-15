/**
 * Arranque de la demostración de la práctica F28 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F28Lab3D } from '../../../engine/f28/F28Lab3D';
import { t } from '../../i18n';
import { useF28 } from '../store';
import { DemoDirectorF28 } from './director';
import { buildDemoScriptF28 } from './script';

let active: DemoDirectorF28 | null = null;

export function activeDemoF28(): DemoDirectorF28 | null {
  return active;
}

export function launchDemoF28(lab: F28Lab3D): () => void {
  const st = useF28.getState;
  const steps = buildDemoScriptF28({
    notebook: (on, tab) => useF28.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF28(lab, steps, {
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
