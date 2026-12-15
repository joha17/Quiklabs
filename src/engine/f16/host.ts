import type { F16Runtime } from '../../app/f16/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F16 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F16Host {
  runtime: F16Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F16Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F16Lens | null): void;
}

/** Lo que se amplía: la pantalla del registrador, la regla, la balanza, el termómetro, la probeta o el medidor de las sondas. */
export type F16Lens = 'logger01' | 'ruler' | 'balance01' | 'thermo01' | 'cyl01' | 'meter01';

/** Los sonidos de F16 son los del sintetizador común. */
export type F16Sound = ReactionSound;
