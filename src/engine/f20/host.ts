import type { F20Runtime } from '../../app/f20/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F20 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F20Host {
  runtime: F20Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F20Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F20Lens | null): void;
}

/** Lo que se amplía: la pantalla del multímetro, la de cada sensor de corriente o los medidores de la fuente. */
export type F20Lens = 'meter01' | 'cs1' | 'cs2' | 'supply01';

/** Los sonidos de F20 son los del sintetizador común. */
export type F20Sound = ReactionSound;
