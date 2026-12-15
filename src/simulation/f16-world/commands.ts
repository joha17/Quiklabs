/**
 * Comandos de F16. La escena (controlador) y el panel accesible solo informan HECHOS del gesto: cuánto se giró la
 * perilla de la plancha o de la fuente, dónde quedó una sonda o un termopar, desde qué altura se soltó el bloque, con
 * qué se tomó (pinza o mano), cuántos golpes dio el agitador o desde qué ángulo se miró una escala. Ninguno recibe
 * «T de equilibrio», «c» ni «completar etapa»: el dominio decide qué pasó.
 */
import type { BarId, BlockId, BlockPlace, Pose, ProbeId, ProbePlace, TcId } from './types';

export type PpeItem = 'coat' | 'goggles' | 'shoes' | 'hair';

export type F16Command =
  // Seguridad y reconocimiento
  | { type: 'equipPpe'; item: PpeItem; on: boolean }
  | { type: 'startWork' }
  | { type: 'inspect'; target: string }
  | { type: 'setPose'; id: string; pose: Pose; support?: string }
  // A — baño caliente, termómetro de referencia y pinza
  | { type: 'hotplatePower'; on: boolean }
  | { type: 'setBathSetpoint'; c: number }
  | { type: 'readThermometer'; viewDeg: number }
  // Sondas y su medidor
  | { type: 'connectProbe'; id: ProbeId; on: boolean }
  | { type: 'placeProbe'; id: ProbeId; place: ProbePlace }
  | { type: 'setProbeTip'; id: ProbeId; cm: number }
  | { type: 'setProbeRange'; id: ProbeId; range: 'low' | 'high' }
  | { type: 'zeroProbe'; id: ProbeId }
  | { type: 'spanProbe'; id: ProbeId }
  | { type: 'readProbe'; id: ProbeId }
  // B/C — calorímetro, balanza y probeta
  | { type: 'tareBalance' }
  | { type: 'moveCup'; to: 'jacket' | 'balance' }
  | { type: 'readMass' }
  | { type: 'fillCylinder'; ml: number }
  | { type: 'readCylinder'; viewDeg: number }
  | { type: 'pourCylinder' }
  | { type: 'emptyCup' }
  | { type: 'setLid'; on: boolean }
  | { type: 'stir'; strokes: number }
  // D — bloques (con pinza o a mano)
  | { type: 'grabBlock'; id: BlockId; tool: 'tongs' | 'hand' }
  | { type: 'placeBlock'; id: BlockId; place: Exclude<BlockPlace, 'tongs' | 'hand'>; dropCm?: number }
  // E — conducción
  | { type: 'sourcePower'; on: boolean }
  | { type: 'coupleSource'; bar: BarId | null; end?: 'metal' | 'plastic' }
  | { type: 'lockStand'; bar: BarId; on: boolean }
  | { type: 'clipTc'; id: TcId; bar: BarId | null; xCm?: number }
  | { type: 'moveTc'; id: TcId; xCm: number }
  | { type: 'tiltTc'; id: TcId; deg: number }
  | { type: 'connectTc'; id: TcId; on: boolean }
  | { type: 'zeroTcs' }
  | { type: 'setInterval'; s: number }
  | { type: 'startRecording' }
  | { type: 'stopRecording' }
  | { type: 'readRuler'; target: TcId; viewDeg: number }
  | { type: 'readDelay'; channel: TcId; run?: number }
  | { type: 'readBarTemp'; channel: TcId; run?: number }
  // Cierre y seguridad
  | { type: 'closeStation' }
  | { type: 'acknowledge' }
  | { type: 'teacherStop'; on: boolean };

export type F16DispatchResult = { ok: boolean; code?: string; id?: string; value?: number; ids?: string[] };

/** Movimientos continuos que no van a la bitácora (sí a la cinta). */
export const UNLOGGED_F16_COMMANDS = new Set<F16Command['type']>(['setPose', 'moveTc', 'tiltTc', 'setProbeTip']);
