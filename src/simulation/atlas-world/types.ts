/**
 * Contratos del dominio del Atlas humano. El estado es JSON puro (sin clases, funciones ni referencias circulares):
 * se guarda, se repite con la misma semilla y se dibuja desde fuera. Aquí no hay nada de React, DOM ni Three.js.
 */
export type Params = Record<string, number | string | boolean>;
export type Vec3 = [number, number, number];

/** Paso fijo del atlas: 0,05 s de reproducción (20 Hz). Cada modelo declara cuánto tiempo biológico representa. */
export const DT = 0.05;

/** Estado mínimo común de todo proceso. */
export interface ModelState {
  /** Parámetros vigentes (los que el usuario ajusta y los fijos del proceso). */
  p: Params;
  /** Tiempo de reproducción acumulado (s). */
  t: number;
  /** Tiempo biológico acumulado, en la unidad del modelo. */
  bt: number;
  /** Contador de eventos biológicos: cambia cuando ocurre algo significativo («avanzar un evento» para aquí). */
  ev: number;
  stage: number;
  /** Estado del generador (mulberry32), para que la misma semilla repita el mismo proceso. */
  rng: number;
  /** Proceso finito terminado: la reproducción se detiene y se ofrece repetir. */
  done: boolean;
  [k: string]: unknown;
}

export interface ModelAction {
  type: string;
  payload: unknown;
}

export type Observed = Record<string, number | string>;

export type BioUnit = 'ms' | 's' | 'min' | 'h' | 'd' | 'wk' | 'mo' | 'ev';

export interface ProcessModel<S extends ModelState = ModelState> {
  id: string;
  version: string;
  /** Unidad del tiempo biológico `bt` (`ev`: tiempo didáctico sin escala física). */
  unit: BioUnit;
  /** Al terminar un ciclo vuelve a empezar (la interfaz identifica el reinicio visual). */
  loops: boolean;
  initialize(parameters: Params, seed: number): S;
  apply(state: Readonly<S>, action: ModelAction): S;
  step(state: Readonly<S>, dt: number): S;
  observe(state: Readonly<S>): Observed;
  validate(state: Readonly<S>): string[];
  /** Versión sin copia para el bucle interno; `step` es su envoltura pura. */
  stepMut(state: S, dt: number): void;
}

export interface AtlasEvent {
  seq: number;
  tick: number;
  code: 'SESSION' | 'PROCESS' | 'STAGE' | 'DONE' | 'PARAM' | 'ACTION' | 'RESTART' | 'PIECE' | 'CONTACT' | 'INVALID';
  params: Record<string, string | number>;
}

export interface AtlasWorld {
  version: 1;
  tick: number;
  timeS: number;
  seed: number;
  rng: number;
  sessionId: string;
  processId: string | null;
  modelId: string | null;
  params: Params;
  /** Parámetros que cambiaron y solo valen al reiniciar el proceso. */
  pendingRestart: string[];
  model: ModelState | null;
  /** Desplazamiento (cm o unidad de la escena) de las piezas desmontadas, por escena. */
  pieces: Record<string, Record<string, Vec3>>;
  events: AtlasEvent[];
  seq: number;
}

export type RejectCode =
  | 'UNKNOWN_SESSION' | 'UNKNOWN_PROCESS' | 'UNKNOWN_PARAM' | 'OUT_OF_RANGE' | 'NO_PROCESS' | 'UNKNOWN_ACTION' | 'FINISHED' | 'STEADY' | 'UNKNOWN_PIECE';
export type DispatchResult = { ok: true; world: AtlasWorld; code?: 'CONTACT' } | { ok: false; world: AtlasWorld; code: RejectCode };

/** Lectura de un indicador: inválida es `null` con `valid: false`, nunca NaN ni Infinity. */
export interface Reading {
  id: string;
  value: number | string | null;
  valid: boolean;
}
