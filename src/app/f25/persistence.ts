/**
 * Persistencia local del intento de F25: mundo (circuito, osciloscopio, registros, placas, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F25World } from '../../simulation/f25-world/types';
import type { F25Notebook } from '../../practices/practice-f25/notebook';
import type { PracticeF25Event } from './runtime';
import type { F25Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F25_SAVE_KEY = 'quiklabs.f25.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF25Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F25Settings;
  world: F25World;
  actions: PracticeF25Event[];
  notebook: F25Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF25Attempt(a: SavedF25Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F25_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF25Attempt(): SavedF25Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F25_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF25Attempt;
    if (a.version !== 1 || !a.world?.plates || !a.world?.scope || !a.notebook?.plateRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF25Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F25_SAVE_KEY));
  } catch {
    /* noop */
  }
}
