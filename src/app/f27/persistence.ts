/**
 * Persistencia local del intento de F27: mundo (circuito RLC, osciloscopio, registros, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F27World } from '../../simulation/f27-world/types';
import type { F27Notebook } from '../../practices/practice-f27/notebook';
import type { PracticeF27Event } from './runtime';
import type { F27Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F27_SAVE_KEY = 'quiklabs.f27.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF27Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F27Settings;
  world: F27World;
  actions: PracticeF27Event[];
  notebook: F27Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF27Attempt(a: SavedF27Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F27_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF27Attempt(): SavedF27Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F27_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF27Attempt;
    if (a.version !== 1 || !a.world?.parts || !a.world?.scope || !a.notebook?.sweepRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF27Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F27_SAVE_KEY));
  } catch {
    /* noop */
  }
}
