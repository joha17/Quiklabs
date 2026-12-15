/**
 * Comandos de F22. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: cuánto se giró la
 * perilla de la fuente o del electroimán, dónde quedó el brazo del soporte, qué cable se enchufó en qué borne, qué
 * placa se puso, cuántos imanes hay en el portaimanes, hacia dónde quedó el goniómetro o desde qué dirección se miró la
 * regla. Ninguno recibe «fuerza», «B» ni «completar etapa»: el dominio decide qué pasó.
 */
import type { LeadId, LeadTarget, MountKind, PlateId, Pose, ProbeAt } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F22Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // A — fuente, amperímetro y cables
  | { type: 'connectLead'; lead: LeadId; to: LeadTarget }
  | { type: 'tightenLead'; lead: LeadId }
  | { type: 'sourceOutput'; on: boolean }
  | { type: 'setCurrent'; a: number }
  | { type: 'setPolarity'; p: 1 | -1 }
  | { type: 'emergencyStop' }
  | { type: 'setAmmeterRange'; idx: number }
  | { type: 'readCurrent' }
  // B — balanza, imanes, soporte y placas
  | { type: 'tareBalance' }
  | { type: 'readMass' }
  | { type: 'setMagnets'; n: number }
  | { type: 'flipMagnets' }
  | { type: 'setArm'; z: number }
  | { type: 'alignStand'; dy: number }
  | { type: 'mountPlate'; plate: PlateId | null }
  | { type: 'clampPlate'; on: boolean }
  | { type: 'readRuler'; viewDeg: number }
  // Sonda Hall
  | { type: 'connectProbe'; on: boolean }
  | { type: 'placeProbe'; at: ProbeAt }
  | { type: 'flipProbe' }
  | { type: 'zeroProbe' }
  | { type: 'setProbeRange'; idx: number }
  | { type: 'readField' }
  // C/D — electroimán, goniómetro, varilla y espira
  | { type: 'emPower'; on: boolean }
  | { type: 'setField'; t: number }
  | { type: 'setEmPolarity'; p: 1 | -1 }
  | { type: 'mountStage'; mount: MountKind }
  | { type: 'lockStage'; on: boolean }
  | { type: 'setAngle'; deg: number }
  | { type: 'readAngle' }
  | { type: 'connectSensor'; on: boolean }
  | { type: 'zeroSensor' }
  | { type: 'readForce' }
  | { type: 'readTorque' }
  | { type: 'readTemperature' }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F22DispatchResult = { ok: boolean; code?: string; id?: string; value?: number };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F22_COMMANDS = new Set<F22Command['type']>(['setPose', 'setArm', 'alignStand', 'setAngle']);
