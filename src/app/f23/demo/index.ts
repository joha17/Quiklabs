/**
 * Arranque de la demostración de la práctica F23 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F23Lab3D } from '../../../engine/f23/F23Lab3D';
import { t } from '../../i18n';
import { useF23 } from '../store';
import { DemoDirectorF23 } from './director';
import { buildDemoScriptF23 } from './script';

let active: DemoDirectorF23 | null = null;

export function activeDemoF23(): DemoDirectorF23 | null {
  return active;
}

export function launchDemoF23(lab: F23Lab3D): () => void {
  const st = useF23.getState;
  const steps = buildDemoScriptF23({
    notebook: (on, tab) => useF23.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF23(lab, steps, {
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
