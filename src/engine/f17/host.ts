import type { F17Runtime } from '../../app/f17/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F17 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F17Host {
  runtime: F17Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F17Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F17Lens | null): void;
}

/** Lo que se amplía: la regla del banco o la pantalla de un instrumento. */
export type F17Lens = 'ruler' | 'gen01' | 'force01' | 'probemeter01' | 'electrometer01' | 'source01' | 'meter01';

/** Los sonidos de F17 son los del sintetizador común. */
export type F17Sound = ReactionSound;
