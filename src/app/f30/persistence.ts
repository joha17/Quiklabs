/**
 * Persistencia local del intento de F30: mundo (láser, módulos, pantalla, fotómetro, barridos, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F30World } from '../../simulation/f30-world/types';
import type { F30Notebook } from '../../practices/practice-f30/notebook';
import type { PracticeF30Event } from './runtime';
import type { F30Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F30_SAVE_KEY = 'quiklabs.f30.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF30Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F30Settings;
  world: F30World;
  actions: PracticeF30Event[];
  notebook: F30Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF30Attempt(a: SavedF30Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F30_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF30Attempt(): SavedF30Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F30_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF30Attempt;
    if (a.version !== 1 || !a.world?.source || !a.world?.meter || !a.notebook?.singleRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF30Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F30_SAVE_KEY));
  } catch {
    /* noop */
  }
}
