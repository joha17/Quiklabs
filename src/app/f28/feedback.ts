/**
 * Retroalimentación de F28: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F28World, SimEvent } from '../../simulation/f28-world/types';
import type { F28Mode } from '../../practices/practice-f28/definition';
import { t } from '../i18n';
import type { F28Sound } from '../../engine/f28/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F28Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  INSTRUMENT_OFF: 'E01', NO_SIGNAL: 'E02', NOT_ZEROED: 'E03', HEAD_TILTED: 'E04', OVER_RANGE: 'E05', READ_DURING_ADJUST: 'E06', DROPPED: 'E13', FORCED_LOCKED_TABLE: 'E14',
  THROUGH_BENCH: 'E15', SEAT_TAKEN: 'E16', IMPACT_DAMAGE: 'E17', TOUCHED_HOT: 'E18', UNSAFE_CLOSE: 'E19', EYE_EXPOSURE: 'E23', SLIT_TOO_WIDE: 'E24', GRATING_TILTED: 'E25',
  NO_BAND: 'E27', ROOM_LIGHTS_ON: 'E29', DETECTOR_SATURATED: 'E31', SENSOR_HIT_HOLDER: 'E34', UNLABELED_PROFILE: 'E38', ARM_AT_STOP: 'E39', ANGLE_NOT_ZEROED: 'E40',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E18', 'E19', 'E23']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_HG', 'INSPECT_SLIT', 'INSPECT_COLLIMATOR', 'INSPECT_GRATING', 'INSPECT_ARM', 'INSPECT_READOUT', 'INSPECT_SOLAR', 'INSPECT_FIBER',
  'INSPECT_RAIL', 'INSPECT_BULB', 'INSPECT_PANEL', 'INSPECT_SUPPLY', 'INSPECT_HEAD', 'INSPECT_LUX', 'INSPECT_CAP', 'INSPECT_POL', 'INSPECT_FILTER', 'INSPECT_LIGHTS',
  'HG_ON', 'HG_OFF', 'SLIT_SET', 'SLIT_CLOSED', 'SLIT_OPEN', 'TABLE_LOCKED', 'TABLE_UNLOCKED', 'DETECTOR_ON', 'DETECTOR_OFF', 'DETECTOR_PLUGGED', 'DETECTOR_UNPLUGGED',
  'GAIN_SET', 'DARK_ZEROED', 'ANGLE_ZEROED', 'SOURCE_PLACED', 'SOURCE_REMOVED', 'SOLAR_ON', 'SOLAR_OFF', 'SOLAR_SHUTTER_OPEN', 'SOLAR_SHUTTER_CLOSED', 'PROFILE_SET',
  'RAIL_SOURCE_SET', 'SUPPLY_ON', 'SUPPLY_OFF', 'CAP_ON', 'CAP_OFF', 'LUX_ON', 'LUX_OFF', 'LUX_PLUGGED', 'LUX_UNPLUGGED', 'LUX_MODE_SET', 'LUX_RANGE_SET', 'LUX_ZEROED',
  'LIGHTS_ON', 'LIGHTS_OFF', 'OPTIC_PLACED', 'OPTIC_REMOVED', 'FILTER_SET', 'ANGLE_READ', 'LIGHT_READ', 'RULER_READ', 'RING_READ', 'STATION_CLOSED', 'STATION_RESET',
  'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['ANGLE_READ', 'LIGHT_READ', 'RULER_READ', 'RING_READ']);

const SOUND: Partial<Record<string, F28Sound>> = {
  EYE_EXPOSURE: 'alert', TOUCHED_HOT: 'alert', UNSAFE_CLOSE: 'alert', IMPACT_DAMAGE: 'alert', DETECTOR_ON: 'click', LUX_ON: 'click', HG_ON: 'click', SOLAR_ON: 'click',
  SUPPLY_ON: 'click', CAP_ON: 'click', OPTIC_PLACED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f28EventFeedback(e: SimEvent, mode: F28Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f28.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f28.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = { deg: 2, um: 0, cm: 1, v: 1, lx: 0, g: 0, max: 0, n: 0, res: 2 };
  if (e.code === 'LIGHT_READ' && typeof params.v === 'number') params.v = String(params.v).replace('.', ',');
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const word = (x: string) => {
    for (const key of [`f28.word.${x}`, `f28.obj.${x}`]) {
      const tr = t(key);
      if (tr !== key) return tr;
    }
    return x;
  };
  for (const k of ['src', 'what', 'profile', 'mode', 'color'] as const) {
    if (typeof params[k] === 'string') params[k] = (params[k] as string).split(', ').map(word).join(', ');
  }
  const key = err ? `f28fb.${err}` : `f28.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F28-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f28LiveFeedback(w: F28World, mode: F28Mode, attemptId: string, sink: Sink): void {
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
  // Simulador solar abierto sin haber leído su etiqueta de procedencia.
  if (w.solar.lampOn && w.solar.shutter && !w.evidence.solarLabel) once('label', 'f28.hint.label');
  // Luxómetro leyendo con las luces de la sala encendidas y la lámpara del riel prendida.
  if (w.lux.power && w.rail.roomLights && w.rail.supplyOn) once('lights', 'f28.hint.lights');
  // Ganancia alta con el Hg: satura.
  if (w.spectro.power && w.spectro.gain >= 100 && w.hg.on && w.spectro.source === 'hg') once('gain', 'f28.hint.gain');
  // Rendija muy abierta.
  if (w.spectro.slitUm > w.params.slitWideUm) once('slit', 'f28.hint.slit');
}
