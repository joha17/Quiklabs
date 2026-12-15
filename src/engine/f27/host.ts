import type { F27Runtime } from '../../app/f27/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F27 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F27Host {
  runtime: F27Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F27Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F27Lens | null): void;
}

/** Lo que se amplía: la pantalla del generador, la del osciloscopio, la del medidor LCR o la del multímetro. */
export type F27Lens = 'gen01' | 'scope01' | 'lcr01' | 'dmm01';

/** Los sonidos de F27 son los del sintetizador común. */
export type F27Sound = ReactionSound;
