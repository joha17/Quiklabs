/**
 * Retroalimentación de F16: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F16World, SimEvent } from '../../simulation/f16-world/types';
import type { F16Mode } from '../../practices/practice-f16/definition';
import { t } from '../i18n';
import type { F16Sound } from '../../engine/f16/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F16Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  CUP_NOT_TARED: 'E01', LID_OPEN: 'E02', METAL_NOT_SOAKED: 'E03', HAND_BURN: 'E04', SLOW_TRANSFER: 'E05', BLOCK_DRY: 'E06', NOT_MIXED: 'E07', PROBE_IN_AIR: 'E08',
  CUP_OVERFLOW: 'E13', TC_WRONG_BAR: 'E14', SOURCE_ON_PLASTIC: 'E16', EQ_TRANSIENT: 'E17', SOURCE_LEFT_ON: 'E20', NOT_ZEROED: 'E21', SENSOR_SATURATED: 'E22',
  NO_SIGNAL: 'E23', LOW_RATE: 'E24', TC_ON_HANDLE: 'E25', TC_TILTED_READ: 'E26', PROBE_UNCALIBRATED: 'E27', STAND_DRIFT: 'E28', PARALLAX: 'E29', READ_BEFORE_STABLE: 'E30',
  CONFIG_DURING_RUN: 'E32', BLOCK_SPLASH: 'E39', READ_AFTER_IMPACT: 'E39', UNSAFE_DISMANTLE: 'E40',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E04', 'E16', 'E40']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_HOTPLATE', 'INSPECT_BATH', 'INSPECT_THERMO', 'INSPECT_ICE', 'INSPECT_TONGS', 'INSPECT_RACK', 'INSPECT_PROBE', 'INSPECT_METER', 'INSPECT_CAL',
  'INSPECT_CUP', 'INSPECT_LID', 'INSPECT_LID_OFF', 'INSPECT_STIRRER', 'INSPECT_BALANCE', 'INSPECT_CYLINDER', 'INSPECT_JUG', 'INSPECT_WASTE', 'INSPECT_BLOCK', 'INSPECT_BLOCK_RACK',
  'INSPECT_BAR', 'INSPECT_SOURCE', 'INSPECT_TC', 'INSPECT_LOGGER', 'INSPECT_RULER', 'HOTPLATE_ON', 'HOTPLATE_OFF', 'SETPOINT_SET', 'PROBE_CONNECTED', 'PROBE_UNPLUGGED',
  'PROBE_PLACED', 'RANGE_SET', 'PROBE_ZEROED', 'PROBE_SPANNED', 'BALANCE_TARED', 'CUP_IN_JACKET', 'CUP_ON_BALANCE', 'CYLINDER_FILLED', 'WATER_POURED', 'CUP_EMPTIED',
  'LID_ON', 'LID_OFF', 'STIRRED', 'BLOCK_TONGS', 'BLOCK_PLACED', 'BLOCK_IN_CAL', 'SOURCE_ON', 'SOURCE_OFF', 'SOURCE_COUPLED', 'SOURCE_PARKED', 'STAND_LOCKED',
  'STAND_RELEASED', 'TC_CLIPPED', 'TC_PARKED', 'TC_CONNECTED', 'TC_UNPLUGGED', 'TC_ZEROED', 'INTERVAL_SET', 'RECORDING_STARTED', 'RECORDING_STOPPED', 'PROBE_READ',
  'THERMO_READ', 'MASS_READ', 'CYLINDER_READ', 'RULER_READ', 'DELAY_READ', 'BAR_TEMP_READ', 'STATION_CLOSED', 'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['PROBE_READ', 'THERMO_READ', 'MASS_READ', 'CYLINDER_READ', 'RULER_READ', 'DELAY_READ', 'BAR_TEMP_READ']);

const SOUND: Partial<Record<string, F16Sound>> = {
  HAND_BURN: 'alert', SOURCE_ON_PLASTIC: 'alert', UNSAFE_DISMANTLE: 'alert', PROBE_CONNECTED: 'click', TC_CONNECTED: 'click', RECORDING_STARTED: 'click', RECORDING_STOPPED: 'click',
  STAND_LOCKED: 'click', HOTPLATE_ON: 'click', HOTPLATE_OFF: 'click', SOURCE_ON: 'click', SOURCE_OFF: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f16EventFeedback(e: SimEvent, mode: F16Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f16.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f16.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = {
    cm: 1, g: 2, ml: 0, n: 0, c: e.code === 'PROBE_READ' ? 2 : 1, s: e.code === 'DELAY_READ' ? 2 : e.code === 'SLOW_TRANSFER' ? 1 : 0, run: 0, res: 2,
  };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f16fb.${err}` : `f16.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F16-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f16LiveFeedback(w: F16World, mode: F16Mode, attemptId: string, sink: Sink): void {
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
  // Bloque en el baño con la plancha apagada: no llega a la temperatura del baño de referencia.
  if (w.blocks.blockAl.place === 'bath' && !w.bath.on && w.bath.T < 40) once('plate', 'f16.hint.plate');
  // Fuente encendida acoplada a una barra sin trabar: la mordaza la corre.
  if (w.source.on && w.source.bar && !w.bars[w.source.bar].locked) once('lock', 'f16.hint.lock');
  // Sonda en el baño caliente con el rango bajo: satura.
  if ((['probe1', 'probe2'] as const).some((p) => w.probes[p].place === 'bath' && w.probes[p].range === 'low' && w.bath.T > 45)) once('range', 'f16.hint.range');
  // Bloque dentro del vaso con la tapa abierta.
  if (w.mix.inAt >= 0 && !w.cup.lid && w.timeS - w.mix.inAt > 3) once('lid', 'f16.hint.lid');
}
