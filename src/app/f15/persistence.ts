/**
 * Persistencia local del intento de F15: mundo (resorte, carga, detector, registros, péndulo, fotopuerta, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F15World } from '../../simulation/f15-world/types';
import type { F15Notebook } from '../../practices/practice-f15/notebook';
import type { PracticeF15Event } from './runtime';
import type { F15Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F15_SAVE_KEY = 'quiklabs.f15.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF15Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F15Settings;
  world: F15World;
  actions: PracticeF15Event[];
  notebook: F15Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF15Attempt(a: SavedF15Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F15_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF15Attempt(): SavedF15Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F15_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF15Attempt;
    if (a.version !== 1 || !a.world?.string || !a.world?.tube || !a.notebook?.standRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF15Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F15_SAVE_KEY));
  } catch {
    /* noop */
  }
}
