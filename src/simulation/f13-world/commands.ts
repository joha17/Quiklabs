/**
 * Comandos de F13. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: cuánto se bajó la masa
 * con la mano y con qué velocidad se soltó, cuánto se separó el balín (ángulo en el plano y transversal), dónde quedó
 * la fotopuerta, a qué altura se subió el gato, con qué inclinación quedó el sensor o la dirección real de la vista al
 * leer una escala. Ninguno recibe «periodo», «k», «g» ni «completar etapa»: el dominio decide qué pasó.
 */
import type { GuardPos, Pose, RefPos, StandId } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F13Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  | { type: 'secureBase'; stand: StandId; on: boolean }
  // A — montaje del resorte
  | { type: 'hangSpring'; on: boolean }
  | { type: 'latchHook'; on: boolean }
  | { type: 'attachHanger'; on: boolean }
  | { type: 'addDisk'; offsetCm: number }
  | { type: 'removeDisk' }
  | { type: 'centerLoad' }
  | { type: 'fitVane'; on: boolean }
  | { type: 'pullMass'; dzCm: number }
  | { type: 'releaseMass'; vCmS: number }
  | { type: 'stopMass' }
  // B — detector de movimiento y registrador
  | { type: 'connectSensor'; on: boolean }
  | { type: 'setJack'; cm: number }
  | { type: 'tiltSensor'; deg: number }
  | { type: 'setGuard'; pos: GuardPos }
  | { type: 'setRange'; idx: number }
  | { type: 'setRate'; hz: number }
  | { type: 'placeReference'; pos: RefPos }
  | { type: 'zeroSensor' }
  | { type: 'calibrateSensor' }
  | { type: 'startRecording' }
  | { type: 'stopRecording' }
  | { type: 'readEquilibrium' }
  | { type: 'readCrest'; n: number; run?: number }
  // C — péndulo
  | { type: 'setLength'; cm: number }
  | { type: 'connectGate'; on: boolean }
  | { type: 'setGateHeight'; cm: number }
  | { type: 'pullBob'; angleDeg: number; lateralDeg: number }
  | { type: 'releaseBob'; vDegS: number }
  | { type: 'stopBob' }
  | { type: 'readAngle'; viewDeg: number }
  | { type: 'readGatePeriod' }
  | { type: 'readScale'; target: 'top' | 'bottom'; viewDeg: number }
  // D — calibración
  | { type: 'placeOnBalance'; item: 'hanger' | 'disks' | null }
  | { type: 'tareBalance' }
  | { type: 'readBalance' }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F13DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F13_COMMANDS = new Set<F13Command['type']>(['setPose', 'pullMass', 'pullBob', 'setJack', 'setGateHeight', 'tiltSensor']);
