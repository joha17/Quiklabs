/**
 * Retroalimentación de F30: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F30World, SimEvent } from '../../simulation/f30-world/types';
import type { F30Mode } from '../../practices/practice-f30/definition';
import { FLAG_ERR_F30, scanningF30 } from '../../simulation/f30-world/world';
import { t } from '../i18n';
import type { F30Sound } from '../../engine/f30/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F30Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  ...Object.fromEntries(Object.values(FLAG_ERR_F30).map(([code, ev]) => [ev, code])),
  NO_POWER: 'E01', MODULE_DROPPED: 'E13', SCREEN_LOCKED_PUSH: 'E14', BELOW_BENCH: 'E15', SLOT_OCCUPIED: 'E16', CARRIAGE_IMPACT: 'E17', BEAM_EXPOSED: 'E18',
  CLOSE_LASER_ON: 'E19', OUT_OF_MODEL: 'E23', CARRIAGE_HIT_HOLDER: 'E30', METER_ZEROED_BEAM: 'E03',
};

/** Errores que en evaluación también se muestran en vivo: la seguridad (haz expuesto, cierre con el láser encendido). */
const SAFETY_ERRS = new Set(['E18', 'E19']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_CASE', 'INSPECT_DETECTOR', 'INSPECT_HOLDER', 'INSPECT_LASER', 'INSPECT_LIGHTS', 'INSPECT_METER', 'INSPECT_RAIL', 'INSPECT_SCREEN',
  'INSPECT_SLIDE', 'INSPECT_SLIT', 'INSPECT_TAPE', 'LASER_ON', 'LASER_OFF', 'SHUTTER_OPEN', 'SHUTTER_CLOSED', 'SOURCE_MODULE', 'MODULE_INSERTED', 'MODULE_REMOVED',
  'MODULE_STORED', 'SCREEN_LOCKED', 'SCREEN_UNLOCKED', 'DETECTOR_CONNECTED', 'DETECTOR_DISCONNECTED', 'DETECTOR_FLIPPED', 'METER_ON', 'METER_OFF', 'METER_ZEROED',
  'GAIN_SET', 'SCAN_STARTED', 'SCAN_DONE', 'LIGHTS_ON', 'LIGHTS_OFF', 'STAGE_RESEATED', 'SPOT_READ', 'DISTANCE_READ', 'WIDTH_READ', 'LABEL_READ', 'WAVELENGTH_READ',
  'INTENSITY_READ', 'FEATURE_READ', 'STATION_CLOSED', 'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['SPOT_READ', 'DISTANCE_READ', 'WIDTH_READ', 'LABEL_READ', 'WAVELENGTH_READ', 'INTENSITY_READ', 'FEATURE_READ']);

const SOUND: Partial<Record<string, F30Sound>> = {
  MODULE_DROPPED: 'break', CARRIAGE_IMPACT: 'clink', CARRIAGE_HIT_HOLDER: 'clink', MODULE_INSERTED: 'clink', SCREEN_LOCKED: 'clink', DETECTOR_CONNECTED: 'click',
  SCAN_DONE: 'click', SHUTTER_OPEN: 'click', SHUTTER_CLOSED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f30EventFeedback(e: SimEvent, mode: F30Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  for (const k of ['inst', 'target', 'id'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f30.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  if (params.kind === 'min' || params.kind === 'max') params.kind = params.kind === 'min' ? 'mínimo' : 'máximo';
  if (typeof params.module === 'string') params.module = t(`f30.module.${params.module}`);
  const dec: Record<string, number> = { cm: 1, mm: 2, nm: 0, mv: 1, mw: 1, ms: 0, min: 0, max: 0, run: 0, n: 0, gain: 0 };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = k === 'gain' ? (params[k] as number).toExponential(0) : fmtNum(params[k] as number, d);
  const key = err ? `f30fb.${err}` : `f30.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F30-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f30LiveFeedback(w: F30World, mode: F30Mode, attemptId: string, sink: Sink): void {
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
  // Barrido con la luz de la sala encendida: el fondo sube y los mínimos no llegan a cero.
  if (scanningF30(w) && w.lights.on) once('lights', 'f30.hint.lights');
  // Barrido con la pantalla suelta: cualquier toque al carro cambia D a mitad de registro.
  if (scanningF30(w) && !w.screen.locked) once('lock', 'f30.hint.lock');
  // Fotómetro sin cero con el haz ya en el detector.
  if (w.meter.on && !w.meter.zeroed && w.source.on && w.source.shutterOpen) once('zero', 'f30.hint.zero');
}
