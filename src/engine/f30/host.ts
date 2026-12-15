import type { F30Runtime } from '../../app/f30/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F30 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F30Host {
  runtime: F30Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F30Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F30Lens | null): void;
}

/** Lo que se amplía: la pantalla del fotómetro con el perfil, la tarjeta con su escala, el micrómetro, la diapositiva, la cinta o la torreta del láser. */
export type F30Lens = 'meter01' | 'card' | 'micrometer' | 'slide' | 'tape' | 'laser01';

/** Los sonidos de F30 son los del sintetizador común. */
export type F30Sound = ReactionSound;
