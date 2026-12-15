/**
 * Retroalimentación de F22: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F22World, SimEvent } from '../../simulation/f22-world/types';
import type { F22Mode } from '../../practices/practice-f22/definition';
import { circuitF22, currentOnF22 } from '../../simulation/f22-world/world';
import { t } from '../i18n';
import type { F22Sound } from '../../engine/f22/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F22Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  PLATE_LOOSE: 'E01', PLATE_TOUCHES_POLE: 'E02', WIRE_OUT_OF_FIELD: 'E03', NOT_TARED: 'E04', TARED_WITH_CURRENT: 'E05', READ_BEFORE_STABLE: 'E06', LOOSE_CONTACT: 'E07',
  VOLTAGE_LIMITED: 'E08', SHORT_TRIP: 'E09', LOOP_OVERLOAD: 'E10', LOOP_RELEASED_LIVE: 'E11', READ_UNLOCKED: 'E12', STAGE_FORCED_LOCKED: 'E13', ARM_COLLISION: 'E14',
  GAP_OCCUPIED: 'E15', SWAP_IN_GAP: 'E16', NO_SIGNAL: 'E21', OPEN_CIRCUIT: 'E22', NOT_ZEROED: 'E23', PROBE_FLIPPED: 'E24', OVERRANGE: 'E25', RANGE_CHANGED_LIVE: 'E26',
  ZERO_WITH_FIELD: 'E27', RULER_PARALLAX: 'E29', HANDLED_ENERGIZED: 'E37', CLOSE_ENERGIZED: 'E38', READ_DURING_TRANSIENT: 'E39',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E09', 'E37', 'E38']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_SOURCE', 'INSPECT_AMMETER', 'INSPECT_LEADS', 'INSPECT_BALANCE', 'INSPECT_MAGNETS', 'INSPECT_STAND', 'INSPECT_PLATES', 'INSPECT_MAGBOX',
  'INSPECT_RULER', 'INSPECT_PROBE', 'INSPECT_EM', 'INSPECT_STAGE', 'INSPECT_SENSOR', 'INSPECT_ROD', 'INSPECT_LOOP', 'INSPECT_THERMO',
  'LEAD_CONNECTED', 'LEAD_REMOVED', 'LEAD_TIGHTENED', 'OUTPUT_ON', 'OUTPUT_OFF', 'POLARITY_SET', 'AMMETER_RANGE', 'BALANCE_TARED', 'MAGNETS_SET', 'MAGNETS_FLIPPED',
  'PLATE_MOUNTED', 'PLATE_REMOVED', 'PLATE_CLAMPED', 'PLATE_UNCLAMPED', 'PROBE_CONNECTED', 'PROBE_DISCONNECTED', 'PROBE_PLACED', 'PROBE_FLIPPED_BY_HAND', 'PROBE_ZEROED',
  'PROBE_RANGE', 'EM_ON', 'EM_OFF', 'EM_POLARITY', 'STAGE_MOUNTED', 'STAGE_UNMOUNTED', 'STAGE_LOCKED', 'STAGE_UNLOCKED', 'SENSOR_CONNECTED', 'SENSOR_DISCONNECTED',
  'SENSOR_ZEROED', 'CURRENT_READ', 'MASS_READ', 'FIELD_READ', 'FORCE_READ', 'TORQUE_READ', 'ANGLE_READ', 'RULER_READ', 'TEMPERATURE_READ', 'STATION_CLOSED',
  'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['CURRENT_READ', 'MASS_READ', 'FIELD_READ', 'FORCE_READ', 'TORQUE_READ', 'ANGLE_READ', 'RULER_READ', 'TEMPERATURE_READ']);

const SOUND: Partial<Record<string, F22Sound>> = {
  SHORT_CIRCUIT: 'alert', SHORT_TRIP: 'alert', EMERGENCY_STOP: 'alert', HANDLED_ENERGIZED: 'alert', CLOSE_ENERGIZED: 'alert', LOOP_HOT: 'alert', OUTPUT_ON: 'click', OUTPUT_OFF: 'click',
  EM_ON: 'click', EM_OFF: 'click', LEAD_CONNECTED: 'click', PROBE_CONNECTED: 'click', SENSOR_CONNECTED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

/** Decimales de cada parámetro numérico según el evento. */
function decimals(code: string): Record<string, number> {
  const intA = code === 'AMMETER_RANGE' || code === 'INSPECT_SOURCE' || code === 'INSPECT_AMMETER';
  return {
    a: intA ? 0 : 2, v: 0, g: 2, t: code === 'PROBE_RANGE' || code === 'INSPECT_PROBE' || code === 'INSPECT_EM' ? 1 : 4, nm: code === 'INSPECT_SENSOR' ? 2 : 5,
    n: code === 'FORCE_READ' ? 4 : 0, deg: 0, cm: code === 'RULER_READ' ? 1 : 0, c: 1, mm: 1, res: 1, max: 0, cm2: 0, p: 0, flipped: 0, locked: 0,
  };
}

export function f22EventFeedback(e: SimEvent, mode: F22Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  for (const k of ['inst', 'what', 'plate', 'mount', 'at', 'lead', 'to', 'code'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f22.term.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  for (const [k, d] of Object.entries(decimals(e.code))) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f22fb.${err}` : `f22.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F22-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f22LiveFeedback(w: F22World, mode: F22Mode, attemptId: string, sink: Sink): void {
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
  const c = circuitF22(w);
  // Salida encendida con el circuito abierto: no circula corriente.
  if (w.source.output && !c.closed && w.source.iSet > 0) once('open', 'f22.hint.open');
  // Corriente por la placa sin trabar.
  if (currentOnF22(w) && c.load === 'holder' && w.stand.plate && !w.stand.clamped) once('clamp', 'f22.hint.clamp');
  // La espira caliente.
  if (w.thermal.loop > w.params.thermal.warnC - 10) once('hot', 'f22.hint.hot');
}
