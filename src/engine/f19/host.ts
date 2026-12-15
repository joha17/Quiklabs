import type { F19Runtime } from '../../app/f19/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F19 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F19Host {
  runtime: F19Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F19Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F19Lens | null): void;
}

/** Lo que se amplía: la pantalla del registrador, la regla, el dinamómetro, la balanza, el termómetro o el generador. */
export type F19Lens = 'logger01' | 'ruler' | 'dyn01' | 'balance01' | 'thermo01' | 'generator01';

/** Los sonidos de F19 son los del sintetizador común. */
export type F19Sound = ReactionSound;
