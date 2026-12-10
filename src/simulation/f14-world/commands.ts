/**
 * Comandos de F14. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: cuánto se desplazó el
 * carro con la mano y con qué velocidad se soltó, cuánto se giró el dial del amortiguador o el mando del motor, si la
 * articulación quedó invertida, con qué giro quedó la cámara o la dirección real de la vista al leer el dial. Ninguno
 * recibe «b», «resonancia» ni «completar etapa»: el dominio decide qué pasó.
 */
import type { Pose } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F14Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  | { type: 'secureBase'; on: boolean }
  // A — oscilador
  | { type: 'seatGlider'; on: boolean }
  | { type: 'attachSpring'; on: boolean }
  | { type: 'pullGlider'; dxCm: number }
  | { type: 'releaseGlider'; vCmS: number }
  | { type: 'stopGlider' }
  // B — amortiguador
  | { type: 'attachDamper'; on: boolean; inverted?: boolean }
  | { type: 'setDamping'; b: number }
  | { type: 'readDial'; viewDeg: number }
  // C — forzador
  | { type: 'coupleDriver'; on: boolean }
  | { type: 'setDriveAmp'; cm: number }
  | { type: 'setFrequency'; hz: number }
  | { type: 'setClutch'; on: boolean }
  | { type: 'motorPower'; on: boolean }
  // E — protección
  | { type: 'mountStops'; on: boolean }
  | { type: 'setCover'; closed: boolean }
  // D — sensores y registrador
  | { type: 'connectCamera'; on: boolean }
  | { type: 'connectForce'; on: boolean }
  | { type: 'connectAccel'; on: boolean }
  | { type: 'setRange'; idx: number }
  | { type: 'setRate'; hz: number }
  | { type: 'tiltCamera'; deg: number }
  | { type: 'placeCard'; on: boolean }
  | { type: 'calibrateCamera' }
  | { type: 'zeroCamera' }
  | { type: 'zeroForce' }
  | { type: 'startRecording' }
  | { type: 'stopRecording' }
  | { type: 'readPosition' }
  | { type: 'readForce' }
  | { type: 'readPeak'; n: number; run?: number }
  | { type: 'readSpeed'; n: number; run?: number }
  | { type: 'readSettle'; run?: number }
  | { type: 'readSteady'; run?: number }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F14DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F14_COMMANDS = new Set<F14Command['type']>(['setPose', 'pullGlider', 'tiltCamera']);
