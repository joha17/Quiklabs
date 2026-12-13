/**
 * Retroalimentación de F15: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F15World, SimEvent } from '../../simulation/f15-world/types';
import type { F15Mode } from '../../practices/practice-f15/definition';
import { stringMovingF15 } from '../../simulation/f15-world/world';
import { t } from '../i18n';
import type { F15Sound } from '../../engine/f15/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F15Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  STRING_SLACK: 'E01', PLUCK_AT_NODE: 'E03', TENSION_CHANGED_MOVING: 'E04', SUPPORT_CHANGED_MOVING: 'E04', MIC_TOO_CLOSE: 'E07', EQUAL_FORKS: 'E10', BELOW_NYQUIST: 'E12',
  MIC_OUTSIDE_TUBE: 'E13', TUBE_CAPPED: 'E14', RESIDUAL_VIBRATION: 'E15', NO_TRIGGER: 'E20', NOT_ZEROED: 'E21', SENSOR_SATURATED: 'E22', NO_SIGNAL: 'E23', LOW_RATE: 'E24',
  VIEW_OCCLUDED: 'E25', SENSOR_TILTED: 'E26', SENSOR_UNCALIBRATED: 'E27', SUPPORT_DRIFT: 'E28', RULER_PARALLAX: 'E29', READ_BEFORE_STABLE: 'E30', CONFIG_DURING_RUN: 'E32',
  READ_AFTER_IMPACT: 'E39', UNSAFE_DISMANTLE: 'E40',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E40']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_EXCITER', 'INSPECT_STRING', 'INSPECT_SUPPORT', 'INSPECT_DYN', 'INSPECT_RULER', 'INSPECT_SENSOR', 'INSPECT_GAUGE', 'INSPECT_BALANCE',
  'INSPECT_SPOOL', 'INSPECT_GENERATOR', 'INSPECT_TUBE', 'INSPECT_SPEAKER', 'INSPECT_MIC', 'INSPECT_CAP', 'INSPECT_THERMO', 'INSPECT_HEATER', 'INSPECT_FORK', 'INSPECT_MALLET',
  'INSPECT_LOGGER', 'SUPPORT_SECURED', 'SUPPORT_RELEASED', 'STRING_MOUNTED', 'STRING_SWAPPED', 'STRING_REMOVED', 'FAR_END_SET', 'TENSION_SET', 'DYN_ZEROED', 'BALANCE_TARED',
  'SAMPLE_ON', 'SAMPLE_OFF', 'SENSOR_CONNECTED', 'MIC_CONNECTED', 'THERMO_CONNECTED', 'GAUGE_PLACED', 'GAUGE_REMOVED', 'SENSOR_CALIBRATED', 'SENSORS_ZEROED', 'VIBRATOR_ON',
  'VIBRATOR_OFF', 'FREQUENCY_SET', 'PULSE_SENT', 'STRING_PLUCKED', 'STRING_MUTED', 'CAP_ON', 'CAP_OFF', 'HEATER_ON', 'HEATER_OFF', 'SETPOINT_SET', 'CLICK_FIRED',
  'FORK_STRUCK', 'FORK_DAMPED', 'RIDER_SET', 'INPUT_SET', 'RATE_SET', 'TRIGGER_ARMED', 'TRIGGER_OFF', 'RANGE_SET', 'GAIN_SET', 'CAPTURE_TRIGGERED', 'RECORDING_STARTED',
  'RECORDING_STOPPED', 'TENSION_READ', 'MASS_READ', 'RULER_READ', 'DRIVE_READ', 'ARRIVAL_READ', 'AMPLITUDE_READ', 'TEMPERATURE_READ', 'FREQUENCY_READ', 'ENVELOPE_READ',
  'STATION_CLOSED', 'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['TENSION_READ', 'MASS_READ', 'RULER_READ', 'DRIVE_READ', 'ARRIVAL_READ', 'AMPLITUDE_READ', 'TEMPERATURE_READ', 'FREQUENCY_READ', 'ENVELOPE_READ']);

const SOUND: Partial<Record<string, F15Sound>> = {
  STRING_SNAPPED: 'alert', VIBRATOR_UNLOADED: 'alert', UNSAFE_DISMANTLE: 'alert', STRING_HIT_SENSOR: 'alert', SENSOR_CONNECTED: 'click', MIC_CONNECTED: 'click',
  THERMO_CONNECTED: 'click', RECORDING_STARTED: 'click', RECORDING_STOPPED: 'click', CAPTURE_TRIGGERED: 'click', SUPPORT_SECURED: 'click', VIBRATOR_ON: 'click', VIBRATOR_OFF: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f15EventFeedback(e: SimEvent, mode: F15Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f15.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f15.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = { cm: 1, n: e.code === 'TENSION_SET' || e.code === 'TENSION_READ' || e.code === 'STRING_SLACK' || e.code === 'TENSION_CHANGED_MOVING' || e.code === 'INSPECT_DYN' ? 1 : 0, hz: e.code === 'RATE_SET' || e.code === 'RECORDING_STARTED' || e.code === 'CAPTURE_TRIGGERED' || e.code === 'INSPECT_LOGGER' || e.code === 'INSPECT_GENERATOR' ? 0 : 2, m: 2, g: 2, mm: 2, s: 5, c: 1, pa: 0, max: 0, run: 0, id: 0, res: 1, gap: 0 };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f15fb.${err}` : `f15.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F15-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f15LiveFeedback(w: F15World, mode: F15Mode, attemptId: string, sink: Sink): void {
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
  // Cuerda vibrando con el poste sin trabar: la reacción lo corre.
  if (stringMovingF15(w) && !w.support.secured && w.string.tension > 1) once('secure', 'f15.hint.secure');
  // Vibrador encendido con la cuerda floja.
  if (w.exciter.on && w.string.tension < w.params.tensionSlack) once('slack', 'f15.hint.slack');
  // Bloque patrón puesto con la cuerda vibrando cerca.
  if (w.gaugeIn && stringMovingF15(w)) once('gauge', 'f15.hint.gauge');
  // Diapasones registrados por debajo de Nyquist.
  if (w.logger.input === 'forks' && w.logger.rateHz < 2 * w.params.forks.f1) once('nyquist', 'f15.hint.nyquist');
}
