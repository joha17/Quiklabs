import type { F14Runtime } from '../../app/f14/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F14 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F14Host {
  runtime: F14Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F14Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F14Lens | null): void;
}

/** Lo que se amplía: la pantalla del registrador o el dial del émbolo. */
export type F14Lens = 'logger01' | 'dial';

/** Los sonidos de F14 son los del sintetizador común. */
export type F14Sound = ReactionSound;
