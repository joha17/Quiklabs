/**
 * Arranque de la demostración de la práctica F30 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F30Lab3D } from '../../../engine/f30/F30Lab3D';
import { t } from '../../i18n';
import { useF30 } from '../store';
import { DemoDirectorF30 } from './director';
import { buildDemoScriptF30 } from './script';

let active: DemoDirectorF30 | null = null;

export function activeDemoF30(): DemoDirectorF30 | null {
  return active;
}

export function launchDemoF30(lab: F30Lab3D): () => void {
  const st = useF30.getState;
  const steps = buildDemoScriptF30({
    notebook: (on, tab) => useF30.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF30(lab, steps, {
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
