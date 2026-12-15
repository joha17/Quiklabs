import type { F24Runtime } from '../../app/f24/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F24 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F24Host {
  runtime: F24Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F24Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F24Lens | null): void;
}

/** Lo que se amplía: el voltímetro, el tacómetro, el torquímetro o la pantalla del analizador. */
export type F24Lens = 'vm01' | 'tacho01' | 'torque01' | 'scope01';

/** Los sonidos de F24 son los del sintetizador común. */
export type F24Sound = ReactionSound;
