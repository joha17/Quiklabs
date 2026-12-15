/**
 * Persistencia local del intento de F23: mundo (carro, imán, bobinas, registrador, registros, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F23World } from '../../simulation/f23-world/types';
import type { F23Notebook } from '../../practices/practice-f23/notebook';
import type { PracticeF23Event } from './runtime';
import type { F23Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F23_SAVE_KEY = 'quiklabs.f23.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF23Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F23Settings;
  world: F23World;
  actions: PracticeF23Event[];
  notebook: F23Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF23Attempt(a: SavedF23Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F23_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF23Attempt(): SavedF23Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F23_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF23Attempt;
    if (a.version !== 1 || !a.world?.cart || !a.world?.coils || !a.notebook?.nominal) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF23Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F23_SAVE_KEY));
  } catch {
    /* noop */
  }
}
