/**
 * Comandos de F26. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: en qué zócalo quedó una
 * pieza, qué palanca se movió, dónde se apoyaron las puntas o se cerró la pinza, cuánto se giró una perilla, desde qué
 * altura se soltó algo. Ninguno recibe «f₀», «energía» ni «completar etapa»: el dominio decide qué pasó.
 */
import type { ClampAt, MeterMode, Pose, ProbeAt, SlotId, TipAt } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F26Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  | { type: 'dropPart'; id: string; heightCm: number }
  // B — módulo LC
  | { type: 'placePart'; id: string; slot: SlotId | null; reversed?: boolean }
  | { type: 'flipCap' }
  | { type: 'setClips'; on: boolean }
  | { type: 'setScrews'; on: boolean }
  | { type: 'touchCap'; id?: string }
  | { type: 'replacePart'; id: string }
  // A — fuente
  | { type: 'supplyPower'; on: boolean }
  | { type: 'setSupplyV'; v: number }
  // C — conmutación y barrera de descarga
  | { type: 'setS1'; on: boolean }
  | { type: 'setS2'; on: boolean }
  | { type: 'dischargeKey'; on: boolean }
  // Multímetro LCR
  | { type: 'setMeterMode'; mode: MeterMode }
  | { type: 'placeProbes'; at: ProbeAt }
  | { type: 'nullMeter' }
  | { type: 'readMeter' }
  // D — osciloscopio y pinza de corriente
  | { type: 'scopePower'; on: boolean }
  | { type: 'setTip'; at: TipAt }
  | { type: 'setGround'; at: 'GND' | 'none' }
  | { type: 'placeClamp'; at: ClampAt | 'cap' }
  | { type: 'flipClamp' }
  | { type: 'zeroClamp' }
  | { type: 'setVdiv'; ch: 'ch1' | 'ch2'; v: number }
  | { type: 'setTdiv'; s: number }
  | { type: 'setTrigger'; mode: 'off' | 'rise' | 'fall' }
  | { type: 'setTrigLevel'; v: number }
  | { type: 'armScope' }
  | { type: 'stopScope' }
  | { type: 'readCursor'; ch: 'ch1' | 'ch2'; tS: number; run?: number }
  | { type: 'readPeriod'; ch: 'ch1' | 'ch2'; cycles: number; run?: number }
  | { type: 'readPeak'; ch: 'ch1' | 'ch2'; n: number; run?: number }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F26DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F26_COMMANDS = new Set<F26Command['type']>(['setPose', 'setSupplyV', 'setTrigLevel']);
