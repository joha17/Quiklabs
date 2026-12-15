/**
 * Persistencia local del intento de F22: mundo (circuito, balanza, imanes, placa, sonda, electroimán, goniómetro, lecturas), libreta,
 * semilla, escenarios y registro de acciones encadenado. Clave propia por usuario (plataforma).
 */
import type { F22World } from '../../simulation/f22-world/types';
import type { F22Notebook } from '../../practices/practice-f22/notebook';
import type { PracticeF22Event } from './runtime';
import type { F22Settings } from './store';
import { scopedKey } from '../platform/scope';
import type { TapeSave } from '../platform/tape';

export const F22_SAVE_KEY = 'quiklabs.f22.intento.v1';

/** Incluye la parte de la cinta que aún no está en IndexedDB (`TapeRecorder.forSave`). */
export interface SavedF22Attempt extends Partial<TapeSave> {
  version: 1;
  savedAt: number;
  attemptId: string;
  settings: F22Settings;
  world: F22World;
  actions: PracticeF22Event[];
  notebook: F22Notebook;
  workflow: unknown;
  ppe: boolean;
  submitted: boolean;
}

export function saveF22Attempt(a: SavedF22Attempt): boolean {
  try {
    localStorage.setItem(scopedKey(F22_SAVE_KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

export function loadF22Attempt(): SavedF22Attempt | null {
  try {
    const raw = localStorage.getItem(scopedKey(F22_SAVE_KEY));
    if (!raw) return null;
    const a = JSON.parse(raw) as SavedF22Attempt;
    if (a.version !== 1 || !a.world?.stand || !a.world?.stage || !a.notebook?.currentRows) return null;
    return a;
  } catch {
    return null;
  }
}

export function clearF22Attempt(): void {
  try {
    localStorage.removeItem(scopedKey(F22_SAVE_KEY));
  } catch {
    /* noop */
  }
}
