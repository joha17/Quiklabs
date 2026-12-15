/**
 * Retroalimentación de F23: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F23World, SimEvent } from '../../simulation/f23-world/types';
import type { F23Mode } from '../../practices/practice-f23/definition';
import { cartMovingF23 } from '../../simulation/f23-world/world';
import { t } from '../i18n';
import type { F23Sound } from '../../engine/f23/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F23Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  LOGGER_OFF: 'E01', LOGGER_OFF_DURING_RUN: 'E01', LEAD_REMOVED_DURING_RUN: 'E02', NO_ZERO: 'E03', ENCODER_INVERTED: 'E04', CLIPPED: 'E05', READ_UNSTABLE: 'E06',
  RANGE_CHANGED_DURING_RUN: 'E07', COIL_DROPPED: 'E13', FORCED_SCREWED: 'E14', THROUGH_BENCH: 'E15', NO_BORE: 'E16', SEAT_OCCUPIED: 'E16', HARD_HIT: 'E17',
  MAGNET_UNGUARDED: 'E18', UNSAFE_DISMANTLE: 'E19', NO_MOTION: 'E21', MOTION_REVERSED: 'E22', SHORTED_READING: 'E26', NO_SIGNAL: 'E27', NO_ENCODER: 'E27',
  PROBES_SWAPPED: 'E28', COIL_REVERSED: 'E29', FORCED_INTO_COIL: 'E31', MAGNET_DROPPED: 'E32', FAR_PASS: 'E34', KEEPER_ON: 'E34', SERIES_MIXED: 'E35',
  COIL_MOVED: 'E36', LOAD_CHANGED_DURING_RUN: 'E37', OHM_PARALLEL: 'E37', LOW_RATE: 'E39',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E18', 'E19']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_RAIL', 'INSPECT_ENCODER', 'INSPECT_CART', 'INSPECT_MAGNET', 'INSPECT_MAGNET_OPEN', 'INSPECT_STAND', 'INSPECT_COIL', 'INSPECT_COIL_SOLID',
  'INSPECT_RACK', 'INSPECT_LOGGER', 'INSPECT_PROBES', 'INSPECT_LOAD', 'INSPECT_OHM', 'COIL_MOUNTED', 'COIL_MOUNTED_REVERSED', 'COIL_UNMOUNTED', 'SCREW_TIGHT', 'SCREW_LOOSE',
  'MAGNET_PLACED', 'MAGNET_PLACED_FLIPPED', 'VOLT_ZEROED', 'OHM_NULLED', 'RECORDING_STARTED', 'RECORDING_STOPPED', 'READ_PEAK', 'READ_AREA', 'READ_AREA_NONE', 'READ_SPEED',
  'READ_SPEED_NONE', 'READ_ENERGY', 'READ_ENERGY_NONE', 'READ_RESISTANCE', 'STATION_CLOSED', 'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['READ_PEAK', 'READ_AREA', 'READ_SPEED', 'READ_ENERGY', 'READ_RESISTANCE']);

const SOUND: Partial<Record<string, F23Sound>> = {
  MAGNET_THROWN: 'alert', MAGNET_UNGUARDED: 'alert', UNSAFE_DISMANTLE: 'alert', HARD_HIT: 'alert', RECORDING_STARTED: 'click', RECORDING_STOPPED: 'click',
  COIL_MOUNTED: 'click', SCREW_TIGHT: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f23EventFeedback(e: SimEvent, mode: F23Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f23.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f23.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = { cm: 1, n: 0, hz: 0, g: 0, gm: 0, mm: 2, run: 0, res: 3 };
  if (typeof params.v === 'number') params.v = String(params.v).replace('.', ',');
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f23fb.${err}` : `f23.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F23-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f23LiveFeedback(w: F23World, mode: F23Mode, attemptId: string, sink: Sink): void {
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
  // Carro rodando con el imán sin clip: un choque fuerte contra el tope lo despide.
  if (cartMovingF23(w) && w.magnet.on === 'cart' && !w.cart.clip) once('clip', 'f23.hint.clip');
  // Registro en curso con el registrador sin cero.
  if (w.recording !== null && !w.logger.zeroed) once('zero', 'f23.hint.zero');
  // Bobina del asiento central con el tornillo flojo mientras el carro pasa.
  if (cartMovingF23(w) && !w.seats.mid.screwed && Object.values(w.coils).some((c) => c.at === 'mid')) once('screw', 'f23.hint.screw');
}
