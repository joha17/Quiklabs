import type { F13Runtime } from '../../app/f13/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F13 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F13Host {
  runtime: F13Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F13Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F13Lens | null): void;
}

/** Lo que se amplía: la pantalla del registrador, la regla del péndulo, el transportador, la balanza o la fotopuerta. */
export type F13Lens = 'logger01' | 'scale01' | 'protractor01' | 'balance01' | 'gate01';

/** Los sonidos de F13 son los del sintetizador común. */
export type F13Sound = ReactionSound;
