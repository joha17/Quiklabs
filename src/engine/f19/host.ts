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

/** Lo que se amplía: la pantalla de un multímetro, las agujas de la fuente o el lector del termopar. */
export type F19Lens = 'mm1' | 'mm2' | 'ps01' | 'thermo01';

/** Los sonidos de F19 son los del sintetizador común. */
export type F19Sound = ReactionSound;
