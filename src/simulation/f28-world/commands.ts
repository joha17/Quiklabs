/**
 * Comandos de F28. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: hasta dónde se giró el
 * brazo del detector o la mesa de la red, cuánto se abrió la rendija, dónde quedó el carro del sensor sobre el riel,
 * cuánto se giró su cabezal o el aro de un polarizador, qué pieza se llevó a qué asiento y desde qué altura se soltó, o
 * desde qué dirección se miró una escala. Ninguno recibe «λ», «E» ni «completar etapa»: el dominio decide qué pasó.
 */
import type { AtmProfile, FilterColor, Pose, RailSeat } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F28Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  /** Se soltó una pieza fuera de un asiento a `heightCm` sobre la mesada. */
  | { type: 'dropItem'; id: string; heightCm: number }
  /** La vista quedó frente a una fuente intensa abierta (la escena lo informa con la posición real del ojo). */
  | { type: 'eyeExposure'; source: 'solar' | 'hg' }
  // Espectrómetro
  | { type: 'placeSource'; which: 'hg' | 'fiber'; on: boolean }
  | { type: 'hgPower'; on: boolean }
  | { type: 'setSlit'; um: number }
  | { type: 'slitShutter'; closed: boolean }
  | { type: 'rotateArm'; deg: number }
  | { type: 'rotateTable'; deg: number }
  | { type: 'lockTable'; on: boolean }
  | { type: 'detectorPower'; on: boolean }
  | { type: 'plugDetector'; on: boolean }
  | { type: 'setGain'; gain: number }
  | { type: 'zeroDark' }
  | { type: 'zeroAngle' }
  | { type: 'readAngle' }
  // Simulador solar
  | { type: 'solarLamp'; on: boolean }
  | { type: 'solarShutter'; open: boolean }
  | { type: 'setProfile'; profile: AtmProfile }
  // Riel: fuente, alimentación, sensor
  | { type: 'swapRailSource' }
  | { type: 'supplyPower'; on: boolean }
  | { type: 'setVolts'; v: number }
  | { type: 'moveSensor'; cm: number }
  | { type: 'rotateHead'; deg: number }
  | { type: 'placeCap'; on: boolean }
  | { type: 'luxPower'; on: boolean }
  | { type: 'plugLux'; on: boolean }
  | { type: 'setLuxMode'; mode: 'lux' | 'irr' }
  | { type: 'setLuxRange'; idx: number }
  | { type: 'zeroLux' }
  | { type: 'readLight' }
  | { type: 'readRuler'; target: 'sensor' | 'filament' | 'housing'; viewDeg: number }
  | { type: 'roomLights'; on: boolean }
  // Polarizadores y filtro
  | { type: 'placeOptic'; id: 'pol1' | 'pol2' | 'filter01'; seat: RailSeat | null }
  | { type: 'rotatePolarizer'; id: 'pol1' | 'pol2'; deg: number }
  | { type: 'readRing'; id: 'pol1' | 'pol2' }
  | { type: 'setFilter'; color: FilterColor }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F28DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F28_COMMANDS = new Set<F28Command['type']>(['setPose', 'rotateArm', 'moveSensor', 'rotateHead', 'rotatePolarizer', 'rotateTable', 'setSlit', 'setVolts']);
