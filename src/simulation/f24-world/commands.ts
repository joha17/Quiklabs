/**
 * Comandos de F24. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: la mano toma o suelta
 * la manivela y la gira a cierta rapidez, se gira la perilla del freno o el selector de la carga, se cierra el cárter,
 * se pone el pasador, se levanta la palanca de las escobillas, se enchufa una punta, se cambia un cartucho. Ninguno
 * recibe «ε», «potencia» ni «completar etapa»: el dominio decide qué pasó.
 */
import type { Pose, TurnsN } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F24Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // A — cárter, pasador y freno
  | { type: 'setGuard'; closed: boolean }
  | { type: 'latchGuard'; on: boolean }
  | { type: 'setPin'; on: boolean }
  | { type: 'setBrake'; level: number }
  // B — rotor e imanes
  | { type: 'swapRotor'; n: TurnsN }
  | { type: 'dropObject'; id: string; heightCm: number; speedCmS: number; seat?: TurnsN }
  | { type: 'forceFixed'; id: string }
  | { type: 'setGap'; wide: boolean }
  | { type: 'flipMagnets' }
  // C — accionamiento
  | { type: 'gripCrank'; on: boolean }
  | { type: 'turnCrank'; rps: number }
  // D — circuito
  | { type: 'setBrushes'; down: boolean }
  | { type: 'resetBreaker' }
  | { type: 'wireLoad'; on: boolean }
  | { type: 'clampLoad'; on: boolean }
  | { type: 'setLoad'; idx: number }
  | { type: 'loadSwitch'; on: boolean }
  | { type: 'voltmeterPower'; on: boolean }
  | { type: 'voltmeterLeads'; on: boolean }
  | { type: 'voltmeterMode'; mode: 'AC' | 'DC' }
  | { type: 'voltmeterRange'; idx: number }
  | { type: 'readVoltmeter' }
  | { type: 'clampProbe'; on: boolean }
  | { type: 'flipProbe' }
  | { type: 'tachoPower'; on: boolean }
  | { type: 'readTacho' }
  | { type: 'zeroTorque' }
  // E — analizador
  | { type: 'scopePower'; on: boolean }
  | { type: 'setRate'; hz: number }
  | { type: 'setVRange'; idx: number }
  | { type: 'setRotorSetting'; n: TurnsN }
  | { type: 'capture' }
  | { type: 'readPeak'; run?: number }
  | { type: 'readFreq'; run?: number }
  | { type: 'readCurrent'; run?: number }
  | { type: 'readTorque'; run?: number }
  | { type: 'readPowerIn'; run?: number }
  | { type: 'readPowerOut'; run?: number }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F24DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta): la pose en la mano y la rapidez de la mano. */
export const UNLOGGED_F24_COMMANDS = new Set<F24Command['type']>(['setPose', 'turnCrank', 'setBrake']);
