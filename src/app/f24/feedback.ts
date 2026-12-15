/**
 * Retroalimentación de F24: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F24World, SimEvent } from '../../simulation/f24-world/types';
import type { F24Mode } from '../../practices/practice-f24/definition';
import { spinningF24 } from '../../simulation/f24-world/world';
import { t } from '../i18n';
import type { F24Sound } from '../../engine/f24/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F24Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  INSTRUMENT_OFF: 'E01', LEAD_OFF: 'E02', NOT_ZEROED: 'E03', PROBE_INVERTED: 'E04', OUT_OF_RANGE: 'E05', READ_WHILE_ADJUSTING: 'E06', CONFIG_DURING_RUN: 'E07',
  DROPPED: 'E13', FORCED_FIXED: 'E14', THROUGH_BENCH: 'E15', SEAT_OCCUPIED: 'E16', IMPACT: 'E17', ENERGIZED_TOUCH: 'E18', UNSAFE_CLOSE: 'E19',
  ROTOR_LOCKED: 'E21', OPEN_OUTPUT: 'E22', LOW_LOAD: 'E23', REVERSED: 'E24', BRUSH_LIFTED: 'E25', ROTOR_MISMATCH: 'E26', MAGNET_INVERTED: 'E27',
  ROTOR_STOPPED_READ: 'E28', CRANK_COLLISION: 'E31', LOAD_LOOSE: 'E32', BREAKER_TRIPPED: 'E35', BREAKER_OPEN: 'E35', NO_HAND: 'E36', TRANSIENT_POWER: 'E37', PIN_IMPACT: 'E40',
};

/** Errores de técnica que en evaluación sí se explican en vivo (seguridad). */
const SAFETY_ERRS = new Set(['E18', 'E19', 'E35', 'E40']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_BASE', 'INSPECT_CRANK', 'INSPECT_TORQUE', 'INSPECT_GUARD', 'INSPECT_GUARD_OPEN', 'INSPECT_ROTOR', 'INSPECT_ROTOR_FREE', 'INSPECT_MAGNETS',
  'INSPECT_MAGNETS_FLIPPED', 'INSPECT_BRUSHES', 'INSPECT_BRUSHES_UP', 'INSPECT_BRAKE', 'INSPECT_PIN', 'INSPECT_PIN_OUT', 'INSPECT_TACHO', 'INSPECT_TACHO_UNCAL', 'INSPECT_TERMINALS',
  'INSPECT_PROBE', 'INSPECT_LOAD', 'INSPECT_LOAD_LOOSE', 'INSPECT_VM', 'INSPECT_SCOPE', 'INSPECT_RACK', 'GUARD_CLOSED', 'GUARD_OPENED', 'GUARD_LATCHED', 'GUARD_UNLATCHED',
  'PIN_IN', 'PIN_OUT', 'CRANK_GRIPPED', 'CRANK_RELEASED', 'BRUSHES_DOWN', 'BRUSHES_UP', 'BREAKER_RESET', 'LOAD_WIRED', 'LOAD_UNWIRED', 'LOAD_CLAMPED', 'LOAD_UNCLAMPED',
  'LOAD_SET', 'LOAD_ON', 'LOAD_OFF', 'VM_ON', 'VM_OFF', 'LEADS_ON', 'LEADS_OFF', 'VM_MODE', 'VM_RANGE', 'VM_READ', 'PROBE_CLAMPED', 'PROBE_UNCLAMPED', 'PROBE_FLIPPED',
  'TACHO_ON', 'TACHO_OFF', 'TACHO_READ', 'TORQUE_ZEROED', 'SCOPE_ON', 'SCOPE_OFF', 'RATE_SET', 'VRANGE_SET', 'ROTOR_SETTING', 'CAPTURE_ARMED', 'CAPTURE_DONE', 'RUN_READ',
  'ROTOR_SWAPPED', 'GAP_SET', 'MAGNETS_FLIPPED', 'STATION_CLOSED', 'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['VM_READ', 'TACHO_READ', 'RUN_READ']);

const SOUND: Partial<Record<string, F24Sound>> = {
  ENERGIZED_TOUCH: 'alert', PIN_IMPACT: 'alert', BREAKER_TRIPPED: 'alert', UNSAFE_CLOSE: 'alert', CARTRIDGE_DAMAGED: 'alert',
  GUARD_LATCHED: 'click', PIN_IN: 'click', PIN_OUT: 'click', BRUSHES_DOWN: 'click', LOAD_ON: 'click', VM_ON: 'click', SCOPE_ON: 'click', TACHO_ON: 'click', TORQUE_ZEROED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');
/** Unidad de cada lectura del analizador (para el aviso de la lectura). */
const RUN_UNIT: Record<string, string> = { peak: 'V', freq: 'Hz', current: 'A', torque: 'N·m', pin: 'W', pout: 'W' };

export function f24EventFeedback(e: SimEvent, mode: F24Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  for (const k of ['inst', 'target', 'id'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f24.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  if (typeof params.kind === 'string') {
    params.unit = RUN_UNIT[params.kind] ?? '';
    params.kind = t(`f24.kindRead.${params.kind}`);
  }
  const dec: Record<string, number> = { v: e.code === 'RUN_READ' ? 4 : 3, rpm: 1, w: 1, a: 2, b: 2, r: 2, hz: 0, ohm: 1 };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  if (e.code === 'RUN_READ' && typeof params.v !== 'string') params.v = '—';
  const key = err ? `f24fb.${err}` : `f24.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F24-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f24LiveFeedback(w: F24World, mode: F24Mode, attemptId: string, sink: Sink): void {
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
  // Girando con el freno puesto.
  if (spinningF24(w) && w.brake > 0) once('brake', 'f24.hint.brake');
  // Analizador con otro rotor declarado.
  if (w.scope.on && w.scope.rotorN !== w.rotor.n) once('rotorN', 'f24.hint.rotorSetting');
  // Girando con el torquímetro sin cero.
  if (spinningF24(w) && !w.torque.zeroed) once('zero', 'f24.hint.zero');
}
