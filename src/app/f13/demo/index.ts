/**
 * Arranque de la demostración de la práctica F13 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F13Lab3D } from '../../../engine/f13/F13Lab3D';
import { t } from '../../i18n';
import { useF13 } from '../store';
import { DemoDirectorF13 } from './director';
import { buildDemoScriptF13 } from './script';

let active: DemoDirectorF13 | null = null;

export function activeDemoF13(): DemoDirectorF13 | null {
  return active;
}

export function launchDemoF13(lab: F13Lab3D): () => void {
  const st = useF13.getState;
  const steps = buildDemoScriptF13({
    notebook: (on, tab) => useF13.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF13(lab, steps, {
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
