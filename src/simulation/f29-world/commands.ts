/**
 * Comandos de F29. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: cuánto se giró el disco
 * o el tornillo de puntería, dónde quedó el brazo del fotómetro o un carro del banco, desde qué dirección se miró la
 * escala. Ninguno recibe «ángulo refractado», «n» ni «imagen nítida»: el trazador de rayos decide qué pasó.
 */
import type { BeamName, BlockOrientation, CarriageId, FilterColor, Pose, SlitKind } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F29Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // Fuente de rayos
  | { type: 'lampPower'; on: boolean }
  | { type: 'setSlit'; slit: SlitKind }
  | { type: 'setFilter'; filter: FilterColor }
  | { type: 'setAim'; cm: number }
  // Plataforma y elemento
  | { type: 'lockPlatform'; on: boolean }
  | { type: 'rotatePlatform'; deg: number }
  | { type: 'placeElement'; item: 'mirror' | 'block' | 'lens'; on: boolean }
  | { type: 'flipBlock'; orient?: BlockOrientation }
  | { type: 'centerElement' }
  | { type: 'alignElement'; viewDeg: number }
  | { type: 'screwElement'; on: boolean }
  | { type: 'rotateElement'; deg: number }
  // Fotómetro
  | { type: 'detectorPower'; on: boolean }
  | { type: 'connectDetector'; on: boolean }
  | { type: 'zeroDetector' }
  | { type: 'setRange'; range: 'high' | 'low' }
  | { type: 'moveDetector'; deg: number }
  | { type: 'flipDetector' }
  // Lecturas de la mesa de rayos
  | { type: 'readAngle'; beam: BeamName; ref: 'normal' | 'surface'; viewDeg: number }
  | { type: 'readCritical'; viewDeg: number }
  | { type: 'readIntensity' }
  // Banco de espejos
  | { type: 'mountMirror'; which: 'concave' | 'convex' | 'lens' | 'none' }
  | { type: 'setAperture'; size: 'small' | 'large' }
  | { type: 'clampCarriage'; id: CarriageId; on: boolean }
  | { type: 'moveCarriage'; id: CarriageId; cm: number }
  | { type: 'objectLamp'; on: boolean }
  | { type: 'readRail'; target: CarriageId; viewDeg: number }
  | { type: 'readImage' }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F29DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F29_COMMANDS = new Set<F29Command['type']>(['setPose', 'moveDetector', 'moveCarriage', 'rotatePlatform', 'rotateElement', 'setAim']);
