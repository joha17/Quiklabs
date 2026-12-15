/**
 * Comandos de F23. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: hasta dónde lleva la
 * mano el carro, en qué asiento y en qué sentido se monta una bobina, en qué borne se engancha cada punta, desde qué
 * altura se suelta el imán. Ninguno recibe «fem», «flujo» ni «completar etapa»: el dominio decide qué pasó.
 */
import type { CoilId, LoadSetting, Pose, ProbeId, SeatId, TerminalId } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F23Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // B — bobinas y soporte
  | { type: 'mountCoil'; coil: CoilId; seat: SeatId; reversed: boolean }
  | { type: 'unmountCoil'; coil: CoilId }
  | { type: 'dropCoil'; coil: CoilId; heightCm: number }
  | { type: 'setScrew'; seat: SeatId; on: boolean }
  | { type: 'slideCoil'; cm: number }
  // C — carro e imán
  | { type: 'dragCart'; xCm: number }
  | { type: 'releaseCart' }
  | { type: 'setClip'; on: boolean }
  | { type: 'liftMagnet' }
  | { type: 'placeMagnet'; flipped: boolean; dropCm: number }
  | { type: 'setKeeper'; on: boolean }
  // D — circuito y registro
  | { type: 'connectProbe'; probe: ProbeId; coil: CoilId | null; term: TerminalId }
  | { type: 'connectLoad'; coil: CoilId | null }
  | { type: 'setLoad'; setting: LoadSetting }
  | { type: 'connectEncoder'; on: boolean }
  | { type: 'setEncoderDir'; dir: 1 | -1 }
  | { type: 'loggerPower'; on: boolean }
  | { type: 'zeroVoltmeter' }
  | { type: 'setRange'; idx: number }
  | { type: 'setRate'; hz: number }
  | { type: 'startRecording' }
  | { type: 'stopRecording' }
  | { type: 'nullOhmmeter' }
  | { type: 'measureResistance'; coil: CoilId }
  // E — lecturas del registro
  | { type: 'readPeak'; sign: 1 | -1; run?: number }
  | { type: 'readArea'; lobe: 1 | 2; run?: number }
  | { type: 'readSpeed'; at: 'coil' | 'in' | 'out'; run?: number }
  | { type: 'readEnergy'; run?: number }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F23DispatchResult = { ok: boolean; code?: string; id?: string; value?: number };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F23_COMMANDS = new Set<F23Command['type']>(['setPose', 'dragCart', 'slideCoil']);
