/**
 * Arranque de la demostración de la práctica F24 sobre una escena ya creada: une el director con el estado de la app.
 */
import type { F24Lab3D } from '../../../engine/f24/F24Lab3D';
import { t } from '../../i18n';
import { useF24 } from '../store';
import { DemoDirectorF24 } from './director';
import { buildDemoScriptF24 } from './script';

let active: DemoDirectorF24 | null = null;

export function activeDemoF24(): DemoDirectorF24 | null {
  return active;
}

export function launchDemoF24(lab: F24Lab3D): () => void {
  const st = useF24.getState;
  const steps = buildDemoScriptF24({
    notebook: (on, tab) => useF24.setState({ notebookOpen: on, notebookTab: tab ?? null }),
    edit: (fn) => st().setNotebook(fn),
  });
  const d = new DemoDirectorF24(lab, steps, {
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
