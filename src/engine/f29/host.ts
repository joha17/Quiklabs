import type { F29Runtime } from '../../app/f29/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F29 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F29Host {
  runtime: F29Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F29Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F29Lens | null): void;
}

/** Lo que se amplía: el transportador del disco, el lector del fotómetro, la regla del banco o la pantalla. */
export type F29Lens = 'disc' | 'meter01' | 'rail' | 'screen01';

/** Los sonidos de F29 son los del sintetizador común. */
export type F29Sound = ReactionSound;
