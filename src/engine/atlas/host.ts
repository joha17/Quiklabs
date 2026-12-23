/** Lo que el visor pide a la aplicación. El motor no conoce React, la tienda ni los textos. */
import type { ModelState, Vec3 } from '../../simulation/atlas-world/types';
import type { PieceVolumes } from '../../simulation/atlas-world/geometry';
import type { ScaleBar } from './scaleBar';

export interface CameraSnap { pos: Vec3; target: Vec3 }

export interface AtlasHost {
  t(key: string): string;
  reducedMotion(): boolean;
  /** Estado a dibujar: el paso anterior, el actual y cuánto se avanzó entre ambos (0–1). */
  frame(): { prev: ModelState | null; cur: ModelState | null; alpha: number };
  /** Con proceso, las etiquetas dan prioridad a las piezas de la fase. */
  labelMode(): 'all' | 'selected' | 'none';
  dragPieces(): boolean;
  select(id: string | null, stack: string[]): void;
  enter(id: string): void;
  canEnter(id: string): boolean;
  movePiece(id: string, offset: Vec3, volumes: PieceVolumes): void;
  /** Avisa una vez de que se intentó mover una pieza fija. */
  pieceFixed(id: string): void;
  scale(bar: ScaleBar | null): void;
  /** La vista está cambiando: atenuar mientras se construye. */
  busy(on: boolean): void;
  /** Cualquier gesto de la persona sobre el visor (detiene la demostración). */
  gesture(): void;
}
