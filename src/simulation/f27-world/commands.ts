/**
 * Comandos de F27. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: en qué zócalo quedó un
 * módulo, en qué fila se clavó el cable, dónde se apoyaron las puntas, cuánto se giró una perilla, qué botón se apretó.
 * Ninguno recibe «corriente», «f₀» ni «completar etapa»: el dominio decide qué pasó.
 */
import type { ClipAt, LeadsAt, MeterMode, Pose, RowId, SlotId, TipAt } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F27Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // B — protoboard
  | { type: 'placePart'; id: string; slot: SlotId | 'lcr' | null; dropCm?: number; speedCmS?: number }
  | { type: 'setLead'; row: RowId }
  | { type: 'dischargeKey'; on: boolean }
  // C — generador
  | { type: 'genPower'; on: boolean }
  | { type: 'setGenMode'; mode: 'sine' | 'square' }
  | { type: 'setGenFreq'; hz: number }
  | { type: 'setGenAmp'; vpp: number }
  | { type: 'setGenZ'; z: '50' | 'low' }
  | { type: 'readGen' }
  // D — osciloscopio
  | { type: 'setTip'; ch: 'ch1' | 'ch2'; at: TipAt }
  | { type: 'setGround'; at: ClipAt }
  | { type: 'setProbeX10'; ch: 'ch1' | 'ch2'; on: boolean }
  | { type: 'setInvert'; on: boolean }
  | { type: 'setVdiv'; ch: 'ch1' | 'ch2'; v: number }
  | { type: 'setTdiv'; s: number }
  | { type: 'setTrigger'; mode: 'off' | 'rise' }
  | { type: 'armScope' }
  | { type: 'stopScope' }
  | { type: 'measure'; ch: 'ch1' | 'ch2'; qty: 'vpp' | 'freq' | 'phase'; run?: number }
  | { type: 'readCursor'; ch: 'ch1' | 'ch2'; tS: number; run?: number }
  // E — medidor LCR y multímetro
  | { type: 'zeroLcr' }
  | { type: 'readLcr' }
  | { type: 'setMeterMode'; mode: MeterMode }
  | { type: 'placeLeads'; at: LeadsAt }
  | { type: 'readMeter' }
  // Cierre, pausa y seguridad
  | { type: 'pause'; on: boolean }
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F27DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F27_COMMANDS = new Set<F27Command['type']>(['setPose', 'setGenFreq', 'setGenAmp', 'pause']);
