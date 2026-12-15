import type { F22Runtime } from '../../app/f22/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F22 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F22Host {
  runtime: F22Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F22Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F22Lens | null): void;
}

/** Lo que se amplía: la fuente, el amperímetro, la balanza, el teslámetro, el sensor, el goniómetro o la regla. */
export type F22Lens = 'source01' | 'ammeter01' | 'balance01' | 'tesla01' | 'fsensor01' | 'stage01' | 'ruler';

/** Los sonidos de F22 son los del sintetizador común. */
export type F22Sound = ReactionSound;
