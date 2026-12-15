/**
 * Arranque de la demostración de la práctica F27 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F27Lab3D } from '../../../engine/f27/F27Lab3D';
import { t } from '../../i18n';
import { useF27 } from '../store';
import { DemoDirectorF27 } from './director';
import { buildDemoScriptF27 } from './script';

let active: DemoDirectorF27 | null = null;

export function activeDemoF27(): DemoDirectorF27 | null {
  return active;
}

export function launchDemoF27(lab: F27Lab3D): () => void {
  const st = useF27.getState;
  const steps = buildDemoScriptF27({
    notebook: (on, tab) => useF27.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF27(lab, steps, {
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
