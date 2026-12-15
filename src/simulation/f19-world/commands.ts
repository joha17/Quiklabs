/**
 * Comandos de F19. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: en qué agujero quedó
 * una punta o cada pata de un componente, a qué posición se giró el selector del multímetro, cuánto se giró la perilla
 * de la fuente, dónde se pinzó el termopar o desde qué dirección se miró la aguja. Ninguno recibe «I», «R» ni
 * «completar etapa»: el dominio resuelve el circuito y decide qué pasó.
 */
import type { CompId, DialPos, MeterId, Pose, TipId } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F19Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // A — protoboard, puntas y puentes
  | { type: 'secureBoard'; on: boolean }
  | { type: 'plug'; tip: TipId; at: string | null }
  // C/E — componentes
  | { type: 'insert'; comp: CompId; a: string; b: string }
  | { type: 'remove'; comp: CompId }
  // B — fuente
  | { type: 'supplyOutput'; on: boolean }
  | { type: 'setVoltage'; v: number }
  | { type: 'setCurrentLimit'; a: number }
  | { type: 'tiltSupply'; on: boolean }
  | { type: 'readSupply'; what: 'V' | 'I'; viewDeg: number }
  // D — multímetros, patrón y termopar
  | { type: 'setDial'; meter: MeterId; pos: DialPos }
  | { type: 'meterRel'; meter: MeterId }
  | { type: 'calibrateMeter'; meter: MeterId }
  | { type: 'setMeterRate'; meter: MeterId; rate: 'fast' | 'slow' }
  | { type: 'replaceFuse'; meter: MeterId }
  | { type: 'readMeter'; meter: MeterId }
  | { type: 'thermoPower'; on: boolean }
  | { type: 'clipThermo'; comp: CompId | null; spot?: 'body' | 'leg' }
  | { type: 'readTemperature' }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F19DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F19_COMMANDS = new Set<F19Command['type']>(['setPose', 'setVoltage', 'setCurrentLimit']);
