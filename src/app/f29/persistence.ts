/**
 * Persistencia local del intento de F29: mundo (fuente, plataforma y elemento, fotómetro, banco de espejos, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F29World } from '../../simulation/f29-world/types';
import type { F29Notebook } from '../../practices/practice-f29/notebook';
import type { PracticeF29Event } from './runtime';
import type { F29Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F29_SAVE_KEY = 'quiklabs.f29.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF29Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F29Settings;
  world: F29World;
  actions: PracticeF29Event[];
  notebook: F29Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF29Attempt(a: SavedF29Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F29_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF29Attempt(): SavedF29Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F29_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF29Attempt;
    if (a.version !== 1 || !a.world?.platform || !a.world?.bench || !a.notebook?.mirrorRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF29Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F29_SAVE_KEY));
  } catch {
    /* noop */
  }
}
