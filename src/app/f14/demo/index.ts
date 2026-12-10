/**
 * Arranque de la demostración de la práctica F14 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F14Lab3D } from '../../../engine/f14/F14Lab3D';
import { t } from '../../i18n';
import { useF14 } from '../store';
import { DemoDirectorF14 } from './director';
import { buildDemoScriptF14 } from './script';

let active: DemoDirectorF14 | null = null;

export function activeDemoF14(): DemoDirectorF14 | null {
  return active;
}

export function launchDemoF14(lab: F14Lab3D): () => void {
  const st = useF14.getState;
  const steps = buildDemoScriptF14({
    notebook: (on, tab) => useF14.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF14(lab, steps, {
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
