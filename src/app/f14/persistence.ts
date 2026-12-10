/**
 * Persistencia local del intento de F14: mundo (resorte, carga, detector, registros, péndulo, fotopuerta, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F14World } from '../../simulation/f14-world/types';
import type { F14Notebook } from '../../practices/practice-f14/notebook';
import type { PracticeF14Event } from './runtime';
import type { F14Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F14_SAVE_KEY = 'quiklabs.f14.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF14Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F14Settings;
  world: F14World;
  actions: PracticeF14Event[];
  notebook: F14Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF14Attempt(a: SavedF14Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F14_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF14Attempt(): SavedF14Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F14_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF14Attempt;
    if (a.version !== 1 || !a.world?.glider || !a.world?.driver || !a.notebook?.forcedRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF14Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F14_SAVE_KEY));
  } catch {
    /* noop */
  }
}
