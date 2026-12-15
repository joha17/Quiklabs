/**
 * Comandos de F30. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: cuánto se giró un
 * tornillo del láser o el tambor del micrómetro, dónde quedó el carro de la pantalla y a qué rapidez se arrastró, dónde
 * se enganchó la cinta, qué módulo se puso en la ranura. Ninguno recibe «a», «d», «λ», «el mínimo está en…» ni
 * «completar etapa»: el dominio decide qué pasó.
 */
import type { Pose, SourceModule } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';
export type ModuleId = 'single01' | 'double01';

export type F30Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // A — fuente
  | { type: 'laserPower'; on: boolean }
  | { type: 'setShutter'; open: boolean }
  | { type: 'selectModule'; module: SourceModule }
  | { type: 'turnScrew'; screw: 'lateral' | 'tilt'; delta: number }
  | { type: 'readWavelength' }
  // B, C — portamuestras, rendija simple y doble rendija
  | { type: 'insertModule'; id: ModuleId }
  | { type: 'removeModule'; id: ModuleId }
  | { type: 'dropModule'; id: ModuleId; fromCm: number }
  | { type: 'setMicrometer'; mm: number }
  | { type: 'setSlide'; mm: number }
  | { type: 'readMicrometer' }
  | { type: 'readSlideLabel' }
  // D — pantalla, detector y carril
  | { type: 'lockScreen'; on: boolean }
  | { type: 'moveScreen'; dCm: number; speedCmS?: number }
  | { type: 'flipDetector' }
  | { type: 'connectDetector'; on: boolean }
  | { type: 'moveStage'; mm: number }
  | { type: 'readSpot' }
  | { type: 'readDistance'; from: 'slit' | 'carriage' }
  // E — fotómetro con barrido
  | { type: 'meterPower'; on: boolean }
  | { type: 'setGain'; idx: number }
  | { type: 'zeroMeter' }
  | { type: 'setStep'; mm: number }
  | { type: 'setRange'; mm: number }
  | { type: 'setSlow'; on: boolean }
  | { type: 'startScan' }
  | { type: 'stopScan' }
  | { type: 'readIntensity' }
  | { type: 'readFeature'; feature: 'min' | 'max'; order: number; run?: number }
  // Sala, cierre y seguridad
  | { type: 'roomLights'; on: boolean }
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F30DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F30_COMMANDS = new Set<F30Command['type']>(['setPose', 'moveStage', 'moveScreen', 'turnScrew', 'setMicrometer', 'setSlide']);
