/**
 * Persistencia local del intento de F24: mundo (rotor, imanes, circuito, instrumentos, capturas, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F24World } from '../../simulation/f24-world/types';
import type { F24Notebook } from '../../practices/practice-f24/notebook';
import type { PracticeF24Event } from './runtime';
import type { F24Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F24_SAVE_KEY = 'quiklabs.f24.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF24Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F24Settings;
  world: F24World;
  actions: PracticeF24Event[];
  notebook: F24Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF24Attempt(a: SavedF24Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F24_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF24Attempt(): SavedF24Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F24_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF24Attempt;
    if (a.version !== 1 || !a.world?.rotor || !a.world?.circuit || !a.notebook?.speedRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF24Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F24_SAVE_KEY));
  } catch {
    /* noop */
  }
}
