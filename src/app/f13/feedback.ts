/**
 * Retroalimentación de F13: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F13World, SimEvent } from '../../simulation/f13-world/types';
import type { F13Mode } from '../../practices/practice-f13/definition';
import { gateAlignedF13, loadMassF13, springMovingF13, swingingF13 } from '../../simulation/f13-world/world';
import { t } from '../i18n';
import type { F13Sound } from '../../engine/f13/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F13Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  SPRING_SLIPPED: 'E01', READ_WHILE_MOVING: 'E02', RELEASE_PUSHED: 'E03', SENSOR_TOO_CLOSE: 'E04', GUARD_IN_BEAM: 'E05', LOAD_CHANGED_MOVING: 'E06',
  CONICAL_SWING: 'E11', LENGTH_CHANGED_SWINGING: 'E13', ECCENTRIC_SWAY: 'E17', CLOSE_MOVING: 'E20', NOT_ZEROED: 'E21', SENSOR_SATURATED: 'E22', NO_SIGNAL: 'E23',
  LOW_RATE: 'E24', BEAM_OCCLUDED: 'E25', SENSOR_TILTED: 'E26', SENSOR_UNCALIBRATED: 'E27', STAND_DRIFT: 'E28', SCALE_PARALLAX: 'E29', READ_BEFORE_STABLE: 'E30',
  CONFIG_DURING_RUN: 'E32', READ_AFTER_IMPACT: 'E39', UNSAFE_DISMANTLE: 'E40',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E01', 'E20', 'E40']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_STAND', 'INSPECT_SPRING', 'INSPECT_HANGER', 'INSPECT_RACK', 'INSPECT_VANE', 'INSPECT_JACK', 'INSPECT_SENSOR', 'INSPECT_GUARD',
  'INSPECT_REFERENCE', 'INSPECT_LOGGER', 'INSPECT_BALANCE', 'INSPECT_PSTAND', 'INSPECT_PIVOT', 'INSPECT_BOB', 'INSPECT_PROTRACTOR', 'INSPECT_SCALE', 'INSPECT_GATE',
  'BASE_SECURED', 'SPRING_HUNG', 'HOOK_LATCHED', 'HANGER_ATTACHED', 'HANGER_RECOVERED', 'DISK_ADDED', 'DISK_REMOVED', 'VANE_FITTED', 'VANE_REMOVED', 'LOAD_CENTERED',
  'SENSOR_CONNECTED', 'GUARD_RING', 'RANGE_SET', 'RATE_SET', 'REFERENCE_NEAR', 'REFERENCE_FAR', 'REFERENCE_ASIDE', 'SENSOR_ZEROED', 'SENSOR_CALIBRATED', 'SENSOR_REZEROED',
  'RECORDING_STARTED', 'RECORDING_STOPPED', 'EQUILIBRIUM_READ', 'CREST_READ', 'PERIOD_READ', 'ANGLE_READ', 'SCALE_READ', 'BALANCE_READ', 'BALANCE_TARED',
  'GATE_CONNECTED', 'LENGTH_SET', 'STATION_CLOSED', 'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['EQUILIBRIUM_READ', 'CREST_READ', 'PERIOD_READ', 'ANGLE_READ', 'SCALE_READ', 'BALANCE_READ']);

const SOUND: Partial<Record<string, F13Sound>> = {
  SPRING_SLIPPED: 'alert', SENSOR_HIT: 'alert', UNSAFE_DISMANTLE: 'alert', CLOSE_MOVING: 'alert', BOB_HIT_GATE: 'alert', MASS_HIT_BELOW: 'alert',
  HOOK_LATCHED: 'click', DISK_ADDED: 'click', DISK_REMOVED: 'click', SENSOR_CONNECTED: 'click', GATE_CONNECTED: 'click', RECORDING_STARTED: 'click', RECORDING_STOPPED: 'click',
  BASE_SECURED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f13EventFeedback(e: SimEvent, mode: F13Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f13.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f13.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  for (const k of ['stand', 'what', 'item'] as const) if (typeof params[k] === 'string') params[k] = t(`f13.part.${params[k]}`);
  const dec: Record<string, number> = { cm: 1, n: 0, hz: 0, res: 1, mm: 1, m: 3, s: e.code === 'PERIOD_READ' ? 4 : 2, deg: 0, g: 2, k: 0, L0: 0, run: 0, near: 0, far: 0, min: 2, max: 1, cms: 1 };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f13fb.${err}` : `f13.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F13-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f13LiveFeedback(w: F13World, mode: F13Mode, attemptId: string, sink: Sink): void {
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
  const s = w.spring;
  // Gancho sin pestillo con carga: al oscilar el resorte se zafa.
  if (s.onHook && !s.latched && s.hanger && loadMassF13(w) >= 0.099) once('latch', 'f13.hint.latch');
  // Carga colgada sin la protección: si cae, golpea el sensor.
  if (s.hanger && s.onHook && w.sensor.guard === 'off') once('guard', 'f13.hint.guard');
  // Oscilando con la base suelta: el soporte desliza.
  if ((springMovingF13(w) && !w.secured.spring) || (swingingF13(w) && !w.secured.pendulum)) once('secure', 'f13.hint.secure');
  // Fotopuerta conectada pero fuera del balín: no registra pasos.
  if (w.gate.connected && swingingF13(w) && !w.pendulum.held && !gateAlignedF13(w)) once('gate', 'f13.hint.gate');
}
