/**
 * Persistencia local del intento de F19: mundo (resorte, carga, detector, registros, péndulo, fotopuerta, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F19World } from '../../simulation/f19-world/types';
import type { F19Notebook } from '../../practices/practice-f19/notebook';
import type { PracticeF19Event } from './runtime';
import type { F19Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F19_SAVE_KEY = 'quiklabs.f19.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF19Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F19Settings;
  world: F19World;
  actions: PracticeF19Event[];
  notebook: F19Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF19Attempt(a: SavedF19Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F19_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF19Attempt(): SavedF19Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F19_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF19Attempt;
    if (a.version !== 1 || !a.world?.string || !a.world?.tube || !a.notebook?.standRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF19Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F19_SAVE_KEY));
  } catch {
    /* noop */
  }
}
