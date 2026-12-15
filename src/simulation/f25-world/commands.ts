/**
 * Comandos de F25. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: en qué zócalo quedó
 * un módulo y en qué sentido, a qué posición se llevó el conmutador, dónde se apoyaron las puntas o la sonda, cuánto se
 * giró una perilla, a qué velocidad se soltó una pieza. Ninguno recibe «τ», «L» ni «completar etapa»: el dominio
 * decide qué pasó.
 */
import type { DiffAt, MeterMode, Pose, ProbeAt, SlotId } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F25Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  /** Pose de lo que se lleva en la mano o se suelta; `speed` (cm/s) es la rapidez con que se soltó o se movió. */
  | { type: 'setPose'; id: string; pose: Pose; support?: string; speed?: number }
  // B — tablero y fuente
  | { type: 'placePart'; id: string; slot: SlotId | null; reversed?: boolean }
  | { type: 'touchTerminal'; target: 'L' | 'R' | 'S' }
  | { type: 'supplyPower'; on: boolean }
  | { type: 'setSupplyV'; v: number }
  | { type: 'setSupplyMode'; mode: 'dc' | 'square' }
  | { type: 'setSupplyFreq'; hz: number }
  // C — conmutador
  | { type: 'setSwitch'; pos: 'charge' | 'open' | 'discharge' }
  // D — multímetro y sondas
  | { type: 'setMeterMode'; mode: MeterMode }
  | { type: 'placeProbes'; at: ProbeAt }
  | { type: 'replaceFuse' }
  | { type: 'readMeter' }
  | { type: 'zeroProbe' }
  | { type: 'calibrateProbe' }
  // E — osciloscopio
  | { type: 'scopePower'; on: boolean }
  | { type: 'setDiff'; at: DiffAt; reversed?: boolean }
  | { type: 'plugCurrent'; on: boolean }
  | { type: 'setVdiv'; v: number }
  | { type: 'setAdiv'; a: number }
  | { type: 'setTdiv'; s: number }
  | { type: 'setTrigger'; mode: 'off' | 'rise' | 'fall' }
  | { type: 'armScope' }
  | { type: 'stopScope' }
  | { type: 'readCursor'; ch: 'ch1' | 'ch2'; tS: number; run?: number }
  | { type: 'readCrossing'; ch: 'ch1' | 'ch2'; level: number; run?: number }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F25DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F25_COMMANDS = new Set<F25Command['type']>(['setPose', 'setSupplyV', 'setSupplyFreq']);
