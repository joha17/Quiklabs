/**
 * Retroalimentación de F14: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F14World, SimEvent } from '../../simulation/f14-world/types';
import type { F14Mode } from '../../practices/practice-f14/definition';
import { drivingF14, gliderMovingF14 } from '../../simulation/f14-world/world';
import { t } from '../i18n';
import type { F14Sound } from '../../engine/f14/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F14Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  DAMPER_INVERTED: 'E01', AMPLITUDE_OVER_TRAVEL: 'E03', DAMPING_CHANGED_MOVING: 'E06', MOTOR_UNCOUPLED: 'E07', MOTOR_OVERSPEED: 'E08', NOT_STEADY: 'E10',
  RELEASE_WHILE_DRIVEN: 'E14', READ_DURING_IMPACTS: 'E15', FREQ_CHANGED_ENGAGED: 'E16', CLOSE_MOTOR_ON: 'E20', NOT_ZEROED: 'E21', SENSOR_SATURATED: 'E22',
  NO_SIGNAL: 'E23', LOW_RATE: 'E24', VIEW_OCCLUDED: 'E25', CAMERA_TILTED: 'E26', CAMERA_UNCALIBRATED: 'E27', BASE_DRIFT: 'E28', DIAL_PARALLAX: 'E29',
  READ_BEFORE_STABLE: 'E30', CONFIG_DURING_RUN: 'E32', READ_AFTER_IMPACT: 'E39', UNSAFE_DISMANTLE: 'E40',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E07', 'E08', 'E20', 'E40']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_BASE', 'INSPECT_RAIL', 'INSPECT_GLIDER', 'INSPECT_SPRING', 'INSPECT_DAMPER', 'INSPECT_MOTOR', 'INSPECT_ECCENTRIC', 'INSPECT_STOPS',
  'INSPECT_COVER', 'INSPECT_CAMERA', 'INSPECT_CARD', 'INSPECT_ACCEL', 'INSPECT_FORCE', 'INSPECT_LOGGER',
  'BASE_SECURED', 'GLIDER_SEATED', 'SPRING_ATTACHED', 'DAMPER_ATTACHED', 'DAMPER_DETACHED', 'DRIVER_COUPLED', 'DRIVER_DECOUPLED', 'CLUTCH_ENGAGED', 'CLUTCH_RELEASED',
  'MOTOR_ON', 'MOTOR_OFF', 'STOPS_MOUNTED', 'STOPS_RETIGHTENED', 'STOPS_REMOVED', 'COVER_CLOSED', 'COVER_OPENED', 'CAMERA_CONNECTED', 'FORCE_CONNECTED', 'ACCEL_CONNECTED',
  'RANGE_SET', 'RATE_SET', 'CARD_PLACED', 'CARD_REMOVED', 'CAMERA_CALIBRATED', 'CAMERA_ZEROED', 'FORCE_ZEROED', 'RECORDING_STARTED', 'RECORDING_STOPPED',
  'POSITION_READ', 'FORCE_READ', 'PEAK_READ', 'SPEED_READ', 'SETTLE_READ', 'STEADY_READ', 'DIAL_READ', 'STATION_CLOSED', 'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['POSITION_READ', 'FORCE_READ', 'PEAK_READ', 'SPEED_READ', 'SETTLE_READ', 'STEADY_READ', 'DIAL_READ']);

const SOUND: Partial<Record<string, F14Sound>> = {
  GLIDER_CRASHED: 'alert', MOTOR_TRIPPED_IMPACTS: 'alert', UNSAFE_DISMANTLE: 'alert', CLOSE_MOTOR_ON: 'alert', INTERLOCK_TRIP: 'alert', MOTOR_OVERSPEED: 'alert',
  GLIDER_HIT_END: 'alert', CAMERA_CONNECTED: 'click', FORCE_CONNECTED: 'click', ACCEL_CONNECTED: 'click', RECORDING_STARTED: 'click', RECORDING_STOPPED: 'click',
  BASE_SECURED: 'click', MOTOR_ON: 'click', MOTOR_OFF: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f14EventFeedback(e: SimEvent, mode: F14Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f14.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f14.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = { cm: 2, n: 0, hz: e.code === 'RATE_SET' || e.code === 'RECORDING_STARTED' ? 0 : 2, m: 4, N: 3, b: 2, s: 2, ms: 2, x: 4, f: 3, v: 3, deg: 0, run: 0, max: 2 };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f14fb.${err}` : `f14.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F14-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f14LiveFeedback(w: F14World, mode: F14Mode, attemptId: string, sink: Sink): void {
  if (mode === 'EVALUATION') return;
  if (firedFor !== attemptId) {
    fired.clear();
    firedFor = attemptId;
  }
  const once = (k: string, key: string) => {
    if (fired.has(k)) return;
    fired.add(k);
    sink.toast('info', t(key));
  };
  // Carro oscilando sin topes: puede llegar al extremo de la guía.
  if (gliderMovingF14(w) && !w.stops.mounted) once('stops', 'f14.hint.stops');
  // Motor en marcha con la cubierta abierta o la base suelta.
  if (drivingF14(w) && !w.baseSecured) once('secure', 'f14.hint.secure');
  // Émbolo con la articulación invertida: el dial no corresponde al b real.
  if (w.damper.attached && w.damper.inverted) once('inverted', 'f14.hint.inverted');
}
