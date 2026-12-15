/**
 * Retroalimentación de F25: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F25World, SimEvent } from '../../simulation/f25-world/types';
import type { F25Mode } from '../../practices/practice-f25/definition';
import { t } from '../i18n';
import type { F25Sound } from '../../engine/f25/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F25Sound): void } } | null;
  settings: { captions: boolean };
}

/** Errores de técnica que en evaluación sí se explican en vivo: los de seguridad. */
const SAFETY_ERRS = new Set(['E18', 'E19', 'E22', 'E28', 'E31', 'E33', 'E34']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'WORK_STARTED', 'INSPECT_SUPPLY', 'INSPECT_SCOPE', 'INSPECT_BOARD', 'INSPECT_SWITCH', 'INSPECT_RESISTOR', 'INSPECT_JUMPER', 'INSPECT_INDUCTOR', 'INSPECT_DIODE',
  'INSPECT_SENSOR', 'INSPECT_MULTIMETER', 'INSPECT_PROBES', 'INSPECT_DIFFPROBE', 'INSPECT_CURRENTLEAD', 'PART_PLACED', 'PART_REMOVED', 'DIODE_FORWARD', 'SUPPLY_ON',
  'SUPPLY_OFF', 'MODE_DC', 'MODE_SQUARE', 'SWITCH_CHARGE', 'SWITCH_DISCHARGE', 'SWITCH_OPEN', 'FUSE_REPLACED', 'SCOPE_ON', 'SCOPE_OFF', 'SCOPE_ARMED', 'SCOPE_RUNNING',
  'SCOPE_TRIGGERED', 'SCOPE_STOPPED', 'PROBE_ZEROED', 'PROBE_CALIBRATED', 'TOUCH_SAFE', 'METER_READ', 'CURSOR_READ', 'CROSSING_READ', 'BLOCK_CLEARED', 'STATION_CLOSED',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['METER_READ', 'CURSOR_READ', 'CROSSING_READ']);

const SOUND: Partial<Record<string, F25Sound>> = {
  OPEN_ARC: 'alert', COIL_PULLED: 'alert', FUSE_BLOWN: 'alert', TOUCH_BLOCKED: 'alert', SWITCH_CHARGE: 'click', SWITCH_DISCHARGE: 'click', SWITCH_OPEN: 'click',
  SUPPLY_ON: 'click', SUPPLY_OFF: 'click', PART_PLACED: 'click', SCOPE_TRIGGERED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f25EventFeedback(e: SimEvent, mode: F25Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : typeof e.params?.err === 'string' ? e.params.err : undefined;
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f25.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f25.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = { v: 3, s: 4, a: 3, mj: 1, run: 0, n: 0, cm: 0 };
  if (typeof params.slot === 'string') params.slot = t(`f25.slot.${params.slot}`);
  for (const k of ['id', 'other'] as const) {
    if (typeof params[k] === 'string') {
      const tr = t(`f25.obj.${params[k]}`);
      if (tr !== `f25.obj.${params[k]}`) params[k] = tr;
    }
  }
  if (typeof params.what === 'string') params.what = t(`f25.what.${params.what}`, { defaultValue: params.what });
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f25fb.${err}` : `f25.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F25-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f25LiveFeedback(w: F25World, mode: F25Mode, attemptId: string, sink: Sink): void {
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
  // Osciloscopio armado sin sonda o sin el cable de corriente.
  if (w.scope.armed && (w.scope.ch1.at === 'none' || !w.scope.ch2.plugged)) once('probes', 'f25.hint.probes');
  // Diodo de supresión ausente con la bobina energizada.
  if (w.slots.l && !w.slots.d && w.supply.on && w.sw.pos === 'charge') once('diode', 'f25.hint.diode');
  // Sonda de corriente sin cero con el osciloscopio armado.
  if (w.scope.armed && w.scope.ch2.plugged && !w.probeZeroed) once('zero', 'f25.hint.zero');
}
