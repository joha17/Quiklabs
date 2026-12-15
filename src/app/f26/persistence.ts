/**
 * Persistencia local del intento de F26: mundo (circuito, osciloscopio, registros, placas, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F26World } from '../../simulation/f26-world/types';
import type { F26Notebook } from '../../practices/practice-f26/notebook';
import type { PracticeF26Event } from './runtime';
import type { F26Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F26_SAVE_KEY = 'quiklabs.f26.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF26Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F26Settings;
  world: F26World;
  actions: PracticeF26Event[];
  notebook: F26Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF26Attempt(a: SavedF26Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F26_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF26Attempt(): SavedF26Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F26_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF26Attempt;
    if (a.version !== 1 || !a.world?.plates || !a.world?.scope || !a.notebook?.plateRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF26Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F26_SAVE_KEY));
  } catch {
    /* noop */
  }
}
