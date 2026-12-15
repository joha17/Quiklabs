import type { F28Runtime } from '../../app/f28/runtime';
import type { ReactionSound } from '../reaction/host';

/** Lo que el motor de F28 necesita de la aplicación (inyectado; el motor no conoce React). */
export interface F28Host {
  runtime: F28Runtime;
  t: (key: string, opts?: Record<string, unknown>) => string;
  getSelected(): string | null;
  select(id: string | null): void;
  notify(level: 'info' | 'warn', key: string, params?: Record<string, unknown>): void;
  sound(name: F28Sound): void;
  reducedMotion(): boolean;
  guidedHints(): boolean;
  showNames(): boolean;
  nameTag(id: string): string;
  onHeldChange?(id: string | null): void;
  /** Lente de lectura: instrumento cuya escala se amplía en la interfaz. */
  onLens?(target: F28Lens | null): void;
}

/** Lo que se amplía: el lector del detector, el luxómetro, la fuente, la regla del riel, el aro del analizador o la etiqueta del simulador. */
export type F28Lens = 'readout01' | 'lux01' | 'supply01' | 'ruler' | 'ring' | 'solar01';

/** Los sonidos de F28 son los del sintetizador común. */
export type F28Sound = ReactionSound;
