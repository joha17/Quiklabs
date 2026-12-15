import type { F21Runtime } from '../../app/f21/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F21 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F21Host {
  runtime: F21Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F21Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F21Lens | null): void;
}

/** Lo que se amplía: la brújula, el inclinómetro, el teslámetro, el amperímetro, el termopar, la fuente o el contador. */
export type F21Lens = 'compass01' | 'dip01' | 'teslameter01' | 'ammeter01' | 'thermo01' | 'supply01' | 'frame01';

/** Los sonidos de F21 son los del sintetizador común. */
export type F21Sound = ReactionSound;
