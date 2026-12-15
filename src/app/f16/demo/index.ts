/**
 * Arranque de la demostración de la práctica F16 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F16Lab3D } from '../../../engine/f16/F16Lab3D';
import { t } from '../../i18n';
import { useF16 } from '../store';
import { DemoDirectorF16 } from './director';
import { buildDemoScriptF16 } from './script';

let active: DemoDirectorF16 | null = null;

export function activeDemoF16(): DemoDirectorF16 | null {
  return active;
}

export function launchDemoF16(lab: F16Lab3D): () => void {
  const st = useF16.getState;
  const steps = buildDemoScriptF16({
    notebook: (on, tab) => useF16.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF16(lab, steps, {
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
