import type { F18Runtime } from '../../app/f18/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F18 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F18Host {
  runtime: F18Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F18Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F18Lens | null): void;
}

/** Lo que se amplía: la pantalla del osciloscopio, la del multímetro, la del electrómetro o la escala del vernier. */
export type F18Lens = 'scope01' | 'dmm01' | 'elec01' | 'vernier';

/** Los sonidos de F18 son los del sintetizador común. */
export type F18Sound = ReactionSound;
