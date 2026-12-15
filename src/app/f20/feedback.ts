/**
 * Retroalimentación de F20: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F20World, SimEvent } from '../../simulation/f20-world/types';
import type { F20Mode } from '../../practices/practice-f20/definition';
import { poweredF20 } from '../../simulation/f20-world/world';
import { t } from '../i18n';
import type { F20Sound } from '../../engine/f20/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F20Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  PART_SHORTED: 'E01', SUPPLY_SHORT: 'E02', SENSOR_PARALLEL: 'E03', VOLTMETER_SERIES: 'E04', RAIL_SPLIT: 'E05', NETWORK_DIFFERS: 'E06', POLARITY_REVERSED: 'E09',
  HOT_CHANGE: 'E10', LEAD_NOT_SEATED: 'E14', BYPASSED: 'E15', AMMETER_BURDEN: 'E17', RESISTOR_BURNT: 'E19', CLOSE_POWERED: 'E20', NOT_ZEROED: 'E21', OVER_RANGE: 'E22',
  NO_SIGNAL: 'E23', STALE_SAMPLE: 'E24', PROBE_BLOCKED: 'E25', SENSOR_REVERSED: 'E26', SENSOR_UNCALIBRATED: 'E27', BOARD_DRIFT: 'E28', NEEDLE_PARALLAX: 'E29',
  READ_BEFORE_STABLE: 'E30', READ_AFTER_DAMAGE: 'E39', UNSAFE_DISMANTLE: 'E40', NODES_MERGED: 'E41', AMMETER_PARALLEL: 'E42', FUSE_BLOWN: 'E42', OHMS_POWERED: 'E43',
};

/** Errores de técnica que en evaluación sí se explican en vivo (seguridad). */
const SAFETY_ERRS = new Set(['E02', 'E03', 'E19', 'E20', 'E40', 'E42']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_BOARD', 'INSPECT_BOARD_SPLIT', 'INSPECT_BULB', 'INSPECT_JUMPER', 'INSPECT_METER', 'INSPECT_METER_FUSE', 'INSPECT_RESISTOR',
  'INSPECT_RESISTOR_BURNT', 'INSPECT_SENSOR', 'INSPECT_SHEET', 'INSPECT_SUPPLY', 'INSPECT_SWITCH', 'INSPECT_TRAY', 'BOARD_SECURED', 'BOARD_RELEASED', 'PART_PLACED',
  'PART_REMOVED', 'PART_REPLACED', 'LEAD_SEATED', 'LEAD_LIFTED', 'LEAD_IN', 'LEAD_OUT', 'SUPPLY_ON', 'SUPPLY_OFF', 'SWITCH_CLOSED', 'SWITCH_OPEN', 'METER_MODE',
  'METER_RANGE', 'METER_REL', 'METER_READ', 'FUSE_REPLACED', 'SENSOR_ZEROED', 'SENSOR_CALIBRATED', 'SENSOR_RATE', 'SENSOR_READ', 'SUPPLY_READ', 'BEEP', 'STATION_CLOSED',
  'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['METER_READ', 'SENSOR_READ', 'SUPPLY_READ', 'BEEP']);

const SOUND: Partial<Record<string, F20Sound>> = {
  SUPPLY_SHORT: 'alert', RESISTOR_BURNT: 'alert', FUSE_BLOWN: 'alert', UNSAFE_DISMANTLE: 'alert', SPARK: 'spark', BEEP: 'click',
  PART_PLACED: 'click', LEAD_SEATED: 'click', LEAD_IN: 'click', BOARD_SECURED: 'click', SUPPLY_ON: 'click', SUPPLY_OFF: 'click', METER_MODE: 'click', SENSOR_ZEROED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f20EventFeedback(e: SimEvent, mode: F20Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  for (const k of ['inst', 'target', 'id'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f20.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  if (typeof params.mode === 'string') params.mode = t(`f20.meterMode.${params.mode}`);
  if (typeof params.what === 'string') params.what = params.what === 'pos' ? '+' : '−';
  const dec: Record<string, number> = { v: e.code === 'METER_READ' ? 3 : 2, a: 2, ma: 2, ohm: 1, c: 0, w: 3, cm: 0 };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f20fb.${err}` : `f20.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F20-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f20LiveFeedback(w: F20World, mode: F20Mode, attemptId: string, sink: Sink): void {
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
  // Piezas en la placa sin sujetarla.
  if (!w.board.secured && Object.values(w.parts).some((p) => p.a.hole || p.b.hole)) once('secure', 'f20.hint.secure');
  // Fuente encendida con la consigna en 0 V.
  if (poweredF20(w) && w.supply.setV < 0.05) once('zeroV', 'f20.hint.zeroV');
  // Fuente en límite de corriente.
  if (poweredF20(w) && w.supply.cc) once('cc', 'f20.hint.cc');
  // Sensor a 2 Hz: la pantalla tarda medio segundo en mostrar el cambio.
  if (Object.values(w.sensors).some((s) => s.rateHz < 20) && Object.values(w.parts).some((p) => p.kind === 'sensor' && p.a.hole)) once('rate', 'f20.hint.rate');
}
