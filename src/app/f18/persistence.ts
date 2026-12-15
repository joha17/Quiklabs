/**
 * Persistencia local del intento de F18: mundo (circuito, osciloscopio, registros, placas, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F18World } from '../../simulation/f18-world/types';
import type { F18Notebook } from '../../practices/practice-f18/notebook';
import type { PracticeF18Event } from './runtime';
import type { F18Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F18_SAVE_KEY = 'quiklabs.f18.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF18Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F18Settings;
  world: F18World;
  actions: PracticeF18Event[];
  notebook: F18Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF18Attempt(a: SavedF18Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F18_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF18Attempt(): SavedF18Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F18_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF18Attempt;
    if (a.version !== 1 || !a.world?.plates || !a.world?.scope || !a.notebook?.plateRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF18Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F18_SAVE_KEY));
  } catch {
    /* noop */
  }
}
