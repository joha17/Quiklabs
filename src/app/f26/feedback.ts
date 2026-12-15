/**
 * Retroalimentación de F26: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F26World, SimEvent } from '../../simulation/f26-world/types';
import type { F26Mode } from '../../practices/practice-f26/definition';
import { t } from '../i18n';
import type { F26Sound } from '../../engine/f26/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F26Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  INSTRUMENT_OFF: 'E01', CABLE_OFF: 'E02', METER_NOT_NULLED: 'E03', CLAMP_INVERTED: 'E04', OUT_OF_RANGE: 'E05', READ_WHILE_SETTLING: 'E06',
  CONFIG_DURING_RUN: 'E07', PART_DROPPED: 'E13', SCREWED: 'E14', TABLE_COLLISION: 'E15', SLOT_OVERLAP: 'E16', PART_IMPACT: 'E17', ENERGIZED_TOUCH: 'E18',
  UNSAFE_CLOSE: 'E19', REVERSED_CAP: 'E21', CAP_DAMAGED: 'E21', OVP_TRIPPED: 'E22', SOURCE_ON_LOOP: 'E23', CHARGED_REMOVAL: 'E24', ALIASING: 'E26',
  METER_LOADS: 'E27', HIGH_R_COIL: 'E28', INDUCTIVE_KICK: 'E29', EXTRA_CAP: 'E30', CLAMP_NOT_ZEROED: 'E32', LOOP_INTERLOCK: 'E34', CLIPS_CLOSED: 'E35',
  FLOATING_INPUT: 'E37', CABLE_COLLISION: 'E39', NO_LOOP: 'E40',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E18', 'E19', 'E21', 'E22', 'E24', 'E29']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'WORK_STARTED', 'INSPECT_SUPPLY', 'INSPECT_SCOPE', 'INSPECT_BOARD', 'INSPECT_SWITCH', 'INSPECT_CAPACITOR', 'INSPECT_INDUCTOR', 'INSPECT_MULTIMETER',
  'INSPECT_PROBES', 'INSPECT_SCOPEPROBE', 'INSPECT_GROUNDCLIP', 'INSPECT_CLAMP',
  'PART_PLACED', 'PART_REMOVED', 'CAP_REVERSED', 'CAP_FORWARD', 'PART_REPLACED', 'CLIPS_CLOSED_OK', 'CLIPS_OPEN', 'SCREWS_TIGHT', 'SCREWS_LOOSE', 'SUPPLY_ON',
  'SUPPLY_OFF', 'S1_CLOSED', 'S1_OPEN', 'S2_CLOSED', 'S2_OPEN', 'KEY_DOWN', 'KEY_UP', 'SCOPE_ON', 'SCOPE_OFF', 'SCOPE_ARMED', 'SCOPE_RUNNING', 'SCOPE_TRIGGERED',
  'SCOPE_STOPPED', 'CLAMP_FLIPPED', 'CLAMP_ZEROED', 'METER_NULLED', 'METER_READ', 'CURSOR_READ', 'PERIOD_READ', 'PEAK_READ', 'BLOCK_CLEARED', 'STATION_CLOSED',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['METER_READ', 'CURSOR_READ', 'PERIOD_READ', 'PEAK_READ']);

const SOUND: Partial<Record<string, F26Sound>> = {
  CAP_DAMAGED: 'alert', INDUCTIVE_KICK: 'alert', OVP_TRIPPED: 'alert', UNSAFE_CLOSE: 'alert', S1_CLOSED: 'click', S1_OPEN: 'click', S2_CLOSED: 'click',
  S2_OPEN: 'click', SUPPLY_ON: 'click', SUPPLY_OFF: 'click', PART_PLACED: 'click', SCOPE_TRIGGERED: 'click', KEY_DOWN: 'click', CLIPS_CLOSED_OK: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f26EventFeedback(e: SimEvent, mode: F26Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f26.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target', 'what'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f26.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = { v: e.code === 'PEAK_READ' || e.code === 'CURSOR_READ' ? 3 : 2, s: 4, run: 0, n: 0, a: 3, cm: 0, max: 0 };
  if (typeof params.slot === 'string') params.slot = t(`f26.slot.${params.slot}`);
  if (typeof params.id === 'string') {
    const tr = t(`f26.obj.${params.id}`);
    if (tr !== `f26.obj.${params.id}`) params.id = tr;
  }
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f26fb.${err}` : `f26.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F26-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f26LiveFeedback(w: F26World, mode: F26Mode, attemptId: string, sink: Sink): void {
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
  // Osciloscopio armado sin punta en el capacitor o sin la masa.
  if (w.scope.armed && (w.scope.ch1.tip === 'none' || w.scope.ground === 'none')) once('probes', 'f26.hint.probes');
  // Electrolítico enchufado en el lazo.
  const cid = w.slots.c;
  if (cid && w.caps[cid].polarized) once('polarity', 'f26.hint.polarity');
  // Pinza sin poner en cero cuando ya está sobre el cable.
  if (w.clamp.at !== 'none' && !w.clamp.zeroed) once('clampZero', 'f26.hint.clampZero');
  // Lazo cerrado con la fuente todavía aplicada.
  if (w.sw.s2 && w.sw.s1 && w.supply.on) once('s1', 'f26.hint.s1');
}
