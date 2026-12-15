/**
 * Persistencia local del intento de F28: mundo (resorte, carga, detector, registros, péndulo, fotopuerta, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F28World } from '../../simulation/f28-world/types';
import type { F28Notebook } from '../../practices/practice-f28/notebook';
import type { PracticeF28Event } from './runtime';
import type { F28Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F28_SAVE_KEY = 'quiklabs.f28.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF28Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F28Settings;
  world: F28World;
  actions: PracticeF28Event[];
  notebook: F28Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF28Attempt(a: SavedF28Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F28_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF28Attempt(): SavedF28Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F28_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF28Attempt;
    if (a.version !== 1 || !a.world?.spectro || !a.world?.rail || !a.notebook?.distRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF28Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F28_SAVE_KEY));
  } catch {
    /* noop */
  }
}
