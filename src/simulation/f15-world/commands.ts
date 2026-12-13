/**
 * Comandos de F15. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: cuánto se giró el
 * tensor o la perilla del generador, cuánto se bajó la palanca del excitador, dónde quedó el carro de cada sensor o la
 * varilla del micrófono, con qué fuerza se golpeó un diapasón o desde qué dirección se miró la regla. Ninguno recibe
 * «v», «c», «modo n» ni «completar etapa»: el dominio decide qué pasó.
 */
import type { LoggerInput, Pose, SensorId, StringType } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F15Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // A — cuerda
  | { type: 'mountString'; on: boolean }
  | { type: 'swapString'; to: StringType }
  | { type: 'secureSupport'; on: boolean }
  | { type: 'setFarEnd'; end: 'fixed' | 'free' }
  | { type: 'flickExciter'; mm: number }
  | { type: 'pluckString'; xCm: number; mm: number }
  | { type: 'muteString' }
  // B — tensión y masa lineal
  | { type: 'setTension'; n: number }
  | { type: 'zeroDynamometer' }
  | { type: 'readTension' }
  | { type: 'tareBalance' }
  | { type: 'placeSample'; on: boolean }
  | { type: 'readMass' }
  | { type: 'readRuler'; target: 'length' | SensorId | 'mic'; viewDeg: number }
  // Vibrador (generador)
  | { type: 'vibratorPower'; on: boolean }
  | { type: 'setFrequency'; hz: number }
  | { type: 'setDriveAmp'; mm: number }
  | { type: 'readDrive' }
  // E — sensores ópticos
  | { type: 'connectSensor'; id: SensorId; on: boolean }
  | { type: 'moveSensor'; id: SensorId; xCm: number }
  | { type: 'tiltSensor'; id: SensorId; deg: number }
  | { type: 'placeGauge'; on: boolean; seat?: number }
  | { type: 'calibrateSensor'; id: SensorId }
  | { type: 'zeroSensors' }
  // C — tubo
  | { type: 'setCap'; on: boolean }
  | { type: 'moveMic'; cm: number }
  | { type: 'moveSpeaker'; cm: number }
  | { type: 'firePulse' }
  | { type: 'heaterPower'; on: boolean }
  | { type: 'setSetpoint'; c: number }
  | { type: 'connectThermo'; on: boolean }
  | { type: 'readTemperature' }
  // D — diapasones
  | { type: 'strikeFork'; id: 'fork1' | 'fork2'; strength: number }
  | { type: 'dampFork'; id: 'fork1' | 'fork2' }
  | { type: 'setRider'; mm: number }
  // Micrófonos y registrador
  | { type: 'connectMic'; id: 'mic1' | 'mic2'; on: boolean }
  | { type: 'setInput'; input: LoggerInput }
  | { type: 'setRate'; hz: number }
  | { type: 'setTrigger'; on: boolean }
  | { type: 'setRange'; idx: number }
  | { type: 'setGain'; gain: 'low' | 'high' }
  | { type: 'startRecording' }
  | { type: 'stopRecording' }
  | { type: 'readArrival'; channel: string; n: number; run?: number }
  | { type: 'readAmplitude'; channel: string; run?: number }
  | { type: 'readFrequency'; run?: number }
  | { type: 'readEnvelope'; n: number; run?: number }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F15DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F15_COMMANDS = new Set<F15Command['type']>(['setPose', 'moveSensor', 'moveMic', 'tiltSensor']);
