/**
 * Persistencia local del intento de F17: mundo (cargas, banco de Coulomb, tablero, papel, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F17World } from '../../simulation/f17-world/types';
import type { F17Notebook } from '../../practices/practice-f17/notebook';
import type { PracticeF17Event } from './runtime';
import type { F17Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F17_SAVE_KEY = 'quiklabs.f17.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF17Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F17Settings;
  world: F17World;
  actions: PracticeF17Event[];
  notebook: F17Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF17Attempt(a: SavedF17Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F17_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF17Attempt(): SavedF17Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F17_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF17Attempt;
    if (a.version !== 1 || !a.world?.coulomb || !a.world?.paper || !a.notebook?.coulombRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF17Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F17_SAVE_KEY));
  } catch {
    /* noop */
  }
}
