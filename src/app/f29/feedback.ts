/**
 * Retroalimentación de F29: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F29World, SimEvent } from '../../simulation/f29-world/types';
import type { F29Mode } from '../../practices/practice-f29/definition';
import { t } from '../i18n';
import type { F29Sound } from '../../engine/f29/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F29Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  DETECTOR_OFF: 'E01', DETECTOR_UNPLUGGED: 'E02', NOT_ZEROED: 'E03', BAD_ZERO: 'E03', DETECTOR_REVERSED: 'E04', DETECTOR_SATURATED: 'E05', READ_BEFORE_STABLE: 'E06',
  RANGE_AFTER_ZERO: 'E07', DROPPED: 'E13', FORCED_LOCK: 'E14', BELOW_BENCH: 'E15', SEAT_TAKEN: 'E16', CARRIAGE_SLAM: 'E17', BENCH_VIBRATION: 'E17', CHANGE_WITH_LAMP_ON: 'E18',
  CLOSE_WITH_LAMP_ON: 'E19', ANGLE_FROM_SURFACE: 'E21', ELEMENT_SKEWED: 'E22', DETECTOR_BEHIND_MIRROR: 'E23', NO_REFRACTED_BEAM: 'E25', NO_REAL_IMAGE: 'E26',
  LARGE_APERTURE: 'E27', LENS_IN_HOLDER: 'E29', VIEW_PARALLAX: 'E30', ELEMENT_OFF_CENTER: 'E31', CARRIAGE_COLLISION: 'E32', EYE_HAZARD: 'E33', DETECTOR_IN_BEAM: 'E37',
  WHITE_LIGHT_READ: 'E38', ELEMENT_SCREWED_MOVE: 'E39', BEAM_OFF_AXIS: 'E41', NO_TIR_FLAT: 'E43', PLATFORM_DRIFT: 'E44', MIRROR_BACK_HIT: 'E45',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E13', 'E18', 'E19', 'E33']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_LAMP', 'INSPECT_PLATFORM', 'INSPECT_MIRROR', 'INSPECT_BLOCK', 'INSPECT_DAMAGED', 'INSPECT_DETECTOR', 'INSPECT_UNCERTIFIED', 'INSPECT_METER',
  'INSPECT_BENCH', 'INSPECT_SPHERICAL', 'INSPECT_LENS', 'INSPECT_SCREEN', 'INSPECT_OBJECT', 'INSPECT_HOLDER', 'LAMP_ON', 'LAMP_OFF', 'WHITE_LIGHT', 'SLIT_SET', 'FILTER_SET',
  'PLATFORM_LOCKED', 'PLATFORM_UNLOCKED', 'ELEMENT_PLACED', 'ELEMENT_REMOVED', 'BLOCK_FLIPPED', 'ELEMENT_ADJUSTED', 'ELEMENT_SCREWED', 'ELEMENT_UNSCREWED', 'DETECTOR_ON',
  'DETECTOR_OFF', 'DETECTOR_CONNECTED', 'DETECTOR_DISCONNECTED', 'DETECTOR_ZEROED', 'RANGE_SET', 'DETECTOR_FLIPPED', 'ANGLE_READ', 'CRITICAL_READ', 'INTENSITY_READ',
  'MIRROR_MOUNTED', 'MIRROR_UNMOUNTED', 'APERTURE_SET', 'OBJECT_LAMP_ON', 'OBJECT_LAMP_OFF', 'RAIL_READ', 'IMAGE_READ', 'STATION_CLOSED', 'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['ANGLE_READ', 'CRITICAL_READ', 'INTENSITY_READ', 'RAIL_READ', 'IMAGE_READ']);

const SOUND: Partial<Record<string, F29Sound>> = {
  EYE_HAZARD: 'alert', DROPPED: 'alert', CARRIAGE_SLAM: 'alert', CARRIAGE_COLLISION: 'alert', LAMP_ON: 'click', LAMP_OFF: 'click', OBJECT_LAMP_ON: 'click', OBJECT_LAMP_OFF: 'click',
  PLATFORM_LOCKED: 'click', ELEMENT_SCREWED: 'click', DETECTOR_CONNECTED: 'click', DETECTOR_ZEROED: 'click', MIRROR_MOUNTED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f29EventFeedback(e: SimEvent, mode: F29Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f29.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f29.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = { cm: 1, deg: 1, uw: e.code === 'INTENSITY_READ' ? 1 : 0, mm: 1, blur: 2, res: 1, off: 1, max: 0, hi: 0, lo: 0, nm: 0, range: 0 };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = Number.isFinite(params[k]) ? fmtNum(params[k] as number, d) : '—';
  const key = err ? `f29fb.${err}` : `f29.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F29-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f29LiveFeedback(w: F29World, mode: F29Mode, attemptId: string, sink: Sink): void {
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
  // Fuente encendida con luz blanca: fuera de la banda calibrada.
  if (w.lamp.on && w.lamp.filter === 'none') once('white', 'f29.hint.white');
  // Elemento sobre el disco sin tornillo con la fuente encendida.
  if (w.lamp.on && w.platform.item !== 'none' && !w.platform.screwed) once('screw', 'f29.hint.screw');
  // Fotómetro encendido sin cero.
  if (w.detector.on && w.detector.connected && w.detector.zeroedRange === null && w.lamp.on) once('zero', 'f29.hint.zero');
  // Imagen buscada con el diafragma grande.
  if (w.bench.objLampOn && w.bench.mounted !== 'none' && w.bench.aperture === 'large') once('aperture', 'f29.hint.aperture');
}
