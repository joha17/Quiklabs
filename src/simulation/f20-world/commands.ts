/**
 * Comandos de F20. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: en qué agujeros quedó
 * cada pata, si se empujó hasta el fondo, dónde se apoyó cada punta, cuánto se giró una perilla o el selector, qué botón
 * se apretó y desde qué dirección se miró la aguja de la fuente. Ninguno recibe «R_eq», «I» ni «completar etapa»: el
 * dominio arma el grafo eléctrico por contactos y resuelve Kirchhoff.
 */
import type { HoleId, MeterMode, Pose, ProbeTarget, SensorId } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F20Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // A/B — protoboard y componentes
  | { type: 'secureBoard'; on: boolean }
  | { type: 'place'; id: string; a: HoleId | null; b: HoleId | null }
  | { type: 'seat'; id: string; end: 'a' | 'b'; on: boolean }
  | { type: 'toggleSwitch'; id: string }
  | { type: 'replacePart'; id: string }
  // C — fuente
  | { type: 'setVoltage'; v: number }
  | { type: 'setLimit'; a: number }
  | { type: 'supplyOutput'; on: boolean }
  | { type: 'supplyLead'; which: 'pos' | 'neg'; hole: HoleId | null }
  | { type: 'readSupply'; what: 'V' | 'A'; viewDeg: number }
  // D — multímetro y sensores de corriente
  | { type: 'meterMode'; mode: MeterMode }
  | { type: 'meterRange'; idx: number }
  | { type: 'meterRel' }
  | { type: 'probe'; which: 'red' | 'black'; at: ProbeTarget }
  | { type: 'readMeter' }
  | { type: 'replaceFuse' }
  | { type: 'zeroSensor'; id: SensorId }
  | { type: 'calibrateSensor'; id: SensorId }
  | { type: 'sensorRate'; id: SensorId; hz: number }
  | { type: 'readSensor'; id: SensorId }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F20DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F20_COMMANDS = new Set<F20Command['type']>(['setPose', 'setVoltage', 'setLimit']);
