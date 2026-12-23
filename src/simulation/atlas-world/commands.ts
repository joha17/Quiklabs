/** Órdenes que acepta el dominio: hechos (qué se abrió, qué valor, cuánto se movió), nunca consecuencias. */
import type { Vec3 } from './types';

export type AtlasCommand =
  | { type: 'openSession'; sessionId: string }
  | { type: 'openProcess'; processId: string; params?: Record<string, number | string | boolean> }
  | { type: 'closeProcess' }
  | { type: 'setParam'; id: string; value: number | string | boolean }
  | { type: 'resetParams' }
  | { type: 'action'; id: string }
  | { type: 'nextEvent' }
  | { type: 'restart' }
  | { type: 'movePiece'; sceneId: string; pieceId: string; offset: Vec3; volumes: import('./geometry').PieceVolumes }
  | { type: 'restorePieces'; sceneId: string; pieceId?: string };
