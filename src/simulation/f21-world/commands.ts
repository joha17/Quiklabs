/**
 * Comandos de F21. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: dónde quedó el carro de
 * la sonda o la brújula, cuánto se giró la sonda, el imán o el inclinómetro, qué lado del marco se enrolló, qué borne se
 * conectó, cuánto se giró una perilla de la fuente o hacia dónde se bajó el inversor. Ninguno recibe «B», «N» ni
 * «completar etapa»: el dominio decide qué pasó.
 */
import type { Pose, ProbeId } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F21Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  | { type: 'levelGrid'; on: boolean }
  // A/D — brújulas y sitio
  | { type: 'placeCompass'; onGrid: boolean; gx?: number; gy?: number }
  | { type: 'readCompass'; viewDeg: number }
  | { type: 'rotateDip'; deg: number }
  | { type: 'readDip'; viewDeg: number }
  | { type: 'setSite'; site: string }
  // B/C — imán, hierro, carro y sondas
  | { type: 'placeMagnet'; onGrid: boolean; gx?: number; gy?: number; deg?: number }
  | { type: 'moveIron'; x: number; y: number }
  | { type: 'moveCarriage'; gx: number; gy: number }
  | { type: 'moveProbe2'; s: number }
  | { type: 'rotateProbe'; id: ProbeId; yawDeg: number }
  | { type: 'tiltProbe'; id: ProbeId; pitchDeg: number }
  | { type: 'sleeveProbe'; id: ProbeId; on: boolean }
  | { type: 'connectProbe'; id: ProbeId; on: boolean }
  | { type: 'teslaPower'; on: boolean }
  | { type: 'setRange'; idx: number }
  | { type: 'zeroProbe'; id: ProbeId }
  | { type: 'readField'; id: ProbeId }
  // E — bobina, fuente, inversor, amperímetro y termopar
  | { type: 'windSide'; dir: 1 | -1 }
  | { type: 'connectLead'; end: 'a' | 'b'; on: boolean }
  | { type: 'setPolarity'; sign: -1 | 0 | 1 }
  | { type: 'supplyPower'; on: boolean }
  | { type: 'setCurrent'; a: number }
  | { type: 'setVoltage'; v: number }
  | { type: 'readCurrent' }
  | { type: 'readTurns' }
  | { type: 'readTemperature' }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F21DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F21_COMMANDS = new Set<F21Command['type']>(['setPose', 'moveCarriage', 'moveProbe2', 'rotateProbe', 'tiltProbe', 'rotateDip', 'moveIron']);
