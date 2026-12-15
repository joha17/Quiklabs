/**
 * Comandos de F17. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: cuánto se giró la
 * perilla del generador o de la fuente, dónde quedó el carro, la sonda o la punta, qué conductor tocó la varilla, a qué
 * electrodo se llevó cada cable, desde qué dirección se miró la regla. Ninguno recibe «F», «E», «k» ni «completar
 * etapa»: el dominio decide qué pasó.
 */
import type { ChargeId, ElectrodeId, Pose, SourceId, Terminal } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F17Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // A — generador y varillas
  | { type: 'setCharge'; nc: number }
  | { type: 'chargeSphere'; target: ChargeId }
  | { type: 'groundSphere'; target: ChargeId }
  // B — banco de Coulomb
  | { type: 'moveCarriage'; rCm: number }
  | { type: 'connectForce'; on: boolean }
  | { type: 'secureSensor'; on: boolean }
  | { type: 'zeroForce' }
  | { type: 'placeCalMass'; on: boolean }
  | { type: 'calibrateForce' }
  | { type: 'tiltForce'; deg: number }
  | { type: 'setForceRange'; idx: number }
  | { type: 'setForceRate'; hz: number }
  | { type: 'placeShield'; on: boolean }
  | { type: 'readForce' }
  | { type: 'readRuler'; viewDeg: number }
  | { type: 'readGap' }
  // C — tablero de campo
  | { type: 'placeSource'; id: SourceId; on: boolean }
  | { type: 'moveSource'; id: SourceId; gx: number; gy: number }
  | { type: 'moveProbe'; gx: number; gy: number }
  | { type: 'connectProbe'; on: boolean }
  | { type: 'zeroProbe' }
  | { type: 'readProbe'; axis: 'x' | 'y' }
  | { type: 'moveVProbe'; gx: number; gy: number; on?: boolean }
  | { type: 'groundElectrometer'; on: boolean }
  | { type: 'readPotential' }
  // D/E — papel conductor, fuente y voltímetro
  | { type: 'moveElectrode'; id: ElectrodeId; px: number; py: number }
  | { type: 'connectLead'; id: ElectrodeId; to: Terminal | null }
  | { type: 'connectCom'; to: ElectrodeId | null }
  | { type: 'supplyPower'; on: boolean }
  | { type: 'setVoltage'; v: number }
  | { type: 'readSupply' }
  | { type: 'setMeterMode'; mode: 'V' | 'A' }
  | { type: 'zeroMeter' }
  | { type: 'moveTip'; px: number; py: number }
  | { type: 'pressTip'; on: boolean }
  | { type: 'readVoltage' }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F17DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F17_COMMANDS = new Set<F17Command['type']>(['setPose', 'moveCarriage', 'moveProbe', 'moveVProbe', 'moveTip', 'tiltForce', 'moveSource']);
