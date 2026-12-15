/**
 * Persistencia local del intento de F20: mundo (protoboard, piezas, fuente, multímetro, sensores, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F20World } from '../../simulation/f20-world/types';
import type { F20Notebook } from '../../practices/practice-f20/notebook';
import type { PracticeF20Event } from './runtime';
import type { F20Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F20_SAVE_KEY = 'quiklabs.f20.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF20Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F20Settings;
  world: F20World;
  actions: PracticeF20Event[];
  notebook: F20Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF20Attempt(a: SavedF20Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F20_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF20Attempt(): SavedF20Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F20_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF20Attempt;
    if (a.version !== 1 || !a.world?.parts || !a.world?.supply || !a.notebook?.mixed) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF20Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F20_SAVE_KEY));
  } catch {
    /* noop */
  }
}
