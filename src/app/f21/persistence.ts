/**
 * Persistencia local del intento de F21: mundo (agujas, imán, sondas, bobina, fuente, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F21World } from '../../simulation/f21-world/types';
import type { F21Notebook } from '../../practices/practice-f21/notebook';
import type { PracticeF21Event } from './runtime';
import type { F21Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F21_SAVE_KEY = 'quiklabs.f21.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF21Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F21Settings;
  world: F21World;
  actions: PracticeF21Event[];
  notebook: F21Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF21Attempt(a: SavedF21Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F21_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF21Attempt(): SavedF21Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F21_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF21Attempt;
    if (a.version !== 1 || !a.world?.coil || !a.world?.probes || !a.notebook?.coilIRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF21Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F21_SAVE_KEY));
  } catch {
    /* noop */
  }
}
