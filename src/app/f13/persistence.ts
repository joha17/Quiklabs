/**
 * Persistencia local del intento de F13: mundo (resorte, carga, detector, registros, péndulo, fotopuerta, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F13World } from '../../simulation/f13-world/types';
import type { F13Notebook } from '../../practices/practice-f13/notebook';
import type { PracticeF13Event } from './runtime';
import type { F13Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F13_SAVE_KEY = 'quiklabs.f13.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF13Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F13Settings;
  world: F13World;
  actions: PracticeF13Event[];
  notebook: F13Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF13Attempt(a: SavedF13Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F13_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF13Attempt(): SavedF13Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F13_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF13Attempt;
    if (a.version !== 1 || !a.world?.spring || !a.world?.pendulum || !a.notebook?.dynRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF13Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F13_SAVE_KEY));
  } catch {
    /* noop */
  }
}
