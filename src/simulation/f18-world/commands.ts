/**
 * Comandos de F18. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: en qué ranura quedó
 * una pieza, a qué posición se llevó el conmutador, dónde se apoyaron las puntas, cuánto se giró una perilla o se
 * deslizó la lámina, desde qué dirección se miró el vernier. Ninguno recibe «τ», «C» ni «completar etapa»: el dominio
 * decide qué pasó.
 */
import type { MeterMode, Pose, ProbeAt, SlotId, TipAt } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F18Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // A — protoboard y fuente
  | { type: 'placePart'; id: string; slot: SlotId | null; reversed?: boolean }
  | { type: 'flipCap' }
  | { type: 'touchCap'; id?: string }
  | { type: 'replacePart'; id: string }
  | { type: 'supplyPower'; on: boolean }
  | { type: 'setSupplyV'; v: number }
  | { type: 'setSupplyMode'; mode: 'dc' | 'square' }
  | { type: 'setSupplyFreq'; hz: number }
  // D — conmutador y llave de descarga
  | { type: 'setSwitch'; pos: 'charge' | 'open' | 'discharge' }
  | { type: 'dischargeKey'; on: boolean }
  // C — multímetro
  | { type: 'setMeterMode'; mode: MeterMode }
  | { type: 'placeProbes'; at: ProbeAt }
  | { type: 'replaceFuse' }
  | { type: 'readMeter' }
  // Osciloscopio
  | { type: 'setTip'; ch: 'ch1' | 'ch2'; at: TipAt }
  | { type: 'setGround'; at: 'GND' | 'N2' | 'none' }
  | { type: 'setVdiv'; ch: 'ch1' | 'ch2'; v: number }
  | { type: 'setTdiv'; s: number }
  | { type: 'setTrigger'; mode: 'off' | 'rise' | 'fall' }
  | { type: 'armScope' }
  | { type: 'stopScope' }
  | { type: 'readCursor'; ch: 'ch1' | 'ch2'; tS: number; run?: number }
  | { type: 'readCrossing'; ch: 'ch1' | 'ch2'; levelV: number; run?: number }
  // B / E — placas, vernier y electrómetro
  | { type: 'setGap'; mm: number }
  | { type: 'lockCarriage'; on: boolean }
  | { type: 'setTilt'; deg: number }
  | { type: 'setSlab'; f: number }
  | { type: 'connectBattery'; on: boolean }
  | { type: 'placeFeeler'; on: boolean }
  | { type: 'zeroVernier' }
  | { type: 'readGap'; faces: 'inner' | 'outer'; viewDeg: number }
  | { type: 'connectElectrometer'; on: boolean }
  | { type: 'zeroElectrometer' }
  | { type: 'placeRef'; on: boolean }
  | { type: 'calibrateElectrometer' }
  | { type: 'readElectrometer'; qty: 'Q' | 'V' }
  | { type: 'groundPlates' }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F18DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F18_COMMANDS = new Set<F18Command['type']>(['setPose', 'setGap', 'setSlab', 'setTilt', 'setSupplyV', 'setSupplyFreq']);
