/**
 * Persistencia local del intento de F16: mundo (resorte, carga, detector, registros, péndulo, fotopuerta, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F16World } from '../../simulation/f16-world/types';
import type { F16Notebook } from '../../practices/practice-f16/notebook';
import type { PracticeF16Event } from './runtime';
import type { F16Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F16_SAVE_KEY = 'quiklabs.f16.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF16Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F16Settings;
  world: F16World;
  actions: PracticeF16Event[];
  notebook: F16Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF16Attempt(a: SavedF16Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F16_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF16Attempt(): SavedF16Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F16_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF16Attempt;
    if (a.version !== 1 || !a.world?.cup || !a.world?.bars || !a.notebook?.mixRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF16Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F16_SAVE_KEY));
  } catch {
    /* noop */
  }
}
