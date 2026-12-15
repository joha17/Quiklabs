/**
 * Retroalimentación de F18: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F18World, SimEvent } from '../../simulation/f18-world/types';
import type { F18Mode } from '../../practices/practice-f18/definition';
import { t } from '../i18n';
import type { F18Sound } from '../../engine/f18/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F18Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  BRIDGED_CAP: 'E01', CURRENT_LIMIT: 'E02', VOLTMETER_SERIES: 'E03', AMMETER_PARALLEL: 'E04', TOUCH_BLOCKED: 'E05', CAP_DAMAGED: 'E06', R_SWAPPED_LIVE: 'E07',
  METER_TRANSIENT: 'E08', SLAB_PARTIAL: 'E12', GAP_STOP: 'E13', OUTER_FACES: 'E14', RESIDUAL_CHARGE: 'E15', EDGE_EFFECT: 'E17', OHM_POWERED: 'E18',
  KEY_WHILE_CHARGING: 'E19', NOT_ZEROED: 'E21', SCOPE_CLIPPED: 'E22', NO_SIGNAL: 'E23', LOW_RATE: 'E24', FEELER_LEFT: 'E25', PLATES_TILTED: 'E26',
  ELEC_UNCALIBRATED: 'E27', CARRIAGE_DRIFT: 'E28', VERNIER_PARALLAX: 'E29', READ_BEFORE_STABLE: 'E30', CONFIG_DURING_RUN: 'E32', RUN_DAMAGED: 'E39',
  UNSAFE_DISMANTLE: 'E40', BAD_WINDOW: 'E41', NOT_CAPACITOR: 'E42', GROUND_LOOP: 'E43',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E04', 'E05', 'E06', 'E40', 'E43']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'WORK_STARTED', 'INSPECT_SUPPLY', 'INSPECT_SCOPE', 'INSPECT_BOARD', 'INSPECT_SWITCH', 'INSPECT_RESISTOR', 'INSPECT_JUMPER', 'INSPECT_CAPACITOR', 'INSPECT_MULTIMETER',
  'INSPECT_PROBES', 'INSPECT_SCOPEPROBE', 'INSPECT_GROUNDCLIP', 'INSPECT_PLATES', 'INSPECT_SLAB', 'INSPECT_BATTERY', 'INSPECT_ELECTROMETER', 'INSPECT_REFCAP', 'INSPECT_FEELER',
  'PART_PLACED', 'PART_REMOVED', 'CAP_REVERSED', 'CAP_FORWARD', 'PART_REPLACED', 'SUPPLY_ON', 'SUPPLY_OFF', 'MODE_DC', 'MODE_SQUARE', 'SWITCH_CHARGE', 'SWITCH_DISCHARGE',
  'SWITCH_OPEN', 'KEY_DOWN', 'KEY_UP', 'FUSE_REPLACED', 'SCOPE_ARMED', 'SCOPE_RUNNING', 'SCOPE_TRIGGERED', 'SCOPE_STOPPED', 'CARRIAGE_LOCKED', 'CARRIAGE_FREE', 'BATTERY_ON',
  'BATTERY_OFF', 'VERNIER_ZEROED', 'ELEC_ZEROED', 'ELEC_CALIBRATED', 'PLATES_GROUNDED', 'METER_READ', 'CURSOR_READ', 'CROSSING_READ', 'GAP_READ', 'CHARGE_READ',
  'POTENTIAL_READ', 'BLOCK_CLEARED', 'STATION_CLOSED',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['METER_READ', 'CURSOR_READ', 'CROSSING_READ', 'GAP_READ', 'CHARGE_READ', 'POTENTIAL_READ']);

const SOUND: Partial<Record<string, F18Sound>> = {
  CAP_DAMAGED: 'alert', FUSE_BLOWN: 'alert', GROUND_LOOP: 'alert', UNSAFE_DISMANTLE: 'alert', SWITCH_CHARGE: 'click', SWITCH_DISCHARGE: 'click', SWITCH_OPEN: 'click',
  SUPPLY_ON: 'click', SUPPLY_OFF: 'click', PART_PLACED: 'click', SCOPE_TRIGGERED: 'click', BATTERY_ON: 'click', BATTERY_OFF: 'click', CARRIAGE_LOCKED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f18EventFeedback(e: SimEvent, mode: F18Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f18.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f18.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = { mm: 2, v: e.code === 'CHARGE_READ' ? 4 : 2, s: 4, run: 0, n: 0 };
  if (typeof params.slot === 'string') params.slot = t(`f18.slot.${params.slot}`);
  if (typeof params.id === 'string') {
    const tr = t(`f18.obj.${params.id}`);
    if (tr !== `f18.obj.${params.id}`) params.id = tr;
  }
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f18fb.${err}` : `f18.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F18-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f18LiveFeedback(w: F18World, mode: F18Mode, attemptId: string, sink: Sink): void {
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
  // Osciloscopio armado sin puntas o sin pinza de masa.
  if (w.scope.armed && (w.scope.ch2.tip === 'none' || w.scope.ground === 'none')) once('probes', 'f18.hint.probes');
  // Electrolítico enchufado al revés con la fuente encendida.
  const cid = w.slots.c;
  if (cid && w.capReversed && w.caps[cid].polarized && w.supply.on) once('polarity', 'f18.hint.polarity');
  // Placas cargadas con el carro sin trabar.
  if (!w.plates.locked && Math.abs(w.plates.Q) > 0) once('lock', 'f18.hint.lock');
  // Electrómetro conectado sin calibrar.
  if (w.elec.connected && w.elec.zeroed && !w.elec.calibrated) once('calibrate', 'f18.hint.calibrate');
}
