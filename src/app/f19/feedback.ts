/**
 * Retroalimentación de F19: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F19World, SimEvent } from '../../simulation/f19-world/types';
import type { F19Mode } from '../../practices/practice-f19/definition';
import { FLAG_ERR_F19, energizedF19, topologyF19 } from '../../simulation/f19-world/world';
import { t } from '../i18n';
import type { F19Sound } from '../../engine/f19/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F19Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  ...Object.fromEntries(Object.values(FLAG_ERR_F19).map(([err, ev]) => [ev, err])),
  WIRED_LIVE: 'E05', SWAPPED_LIVE: 'E15', TOUCHED_HOT: 'E09', FUSE_BLOWN: 'E01', UNSAFE_CLOSE: 'E40',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E01', 'E05', 'E09', 'E14', 'E15', 'E40']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_BOARD', 'INSPECT_SUPPLY', 'INSPECT_TRAY', 'INSPECT_RESISTOR', 'INSPECT_LAMP', 'INSPECT_METER', 'INSPECT_REF', 'INSPECT_THERMO', 'INSPECT_LEADS',
  'INSPECT_JUMPERS', 'BOARD_SECURED', 'BOARD_RELEASED', 'LIMIT_SET', 'SUPPLY_TILTED', 'SUPPLY_LEVEL', 'RATE_SET', 'FUSE_REPLACED', 'THERMO_ON', 'THERMO_OFF', 'COMPONENT_INSERTED',
  'COMPONENT_REMOVED', 'OUTPUT_ON', 'OUTPUT_OFF', 'METER_ZEROED', 'METER_CALIBRATED', 'THERMO_CLIPPED', 'THERMO_UNCLIPPED', 'METER_READ', 'SUPPLY_READ', 'TEMPERATURE_READ',
  'STATION_CLOSED', 'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['METER_READ', 'SUPPLY_READ', 'TEMPERATURE_READ']);

const SOUND: Partial<Record<string, F19Sound>> = {
  RESISTOR_BURNT: 'alert', FUSE_BLOWN: 'alert', SPARK: 'alert', UNSAFE_CLOSE: 'alert', TOUCHED_HOT: 'alert', OUTPUT_ON: 'click', OUTPUT_OFF: 'click', BOARD_SECURED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f19EventFeedback(e: SimEvent, mode: F19Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f19.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  if (typeof params.pos === 'string') params.pos = t(`f19.dial.${params.pos}`);
  const dec: Record<string, number> = { v: e.code === 'METER_READ' ? -1 : 2, a: 2, r: 0, tol: 0, w: 2, c: 1, rate: 1, n: 0, res: 1 };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = d < 0 ? String(params[k]).replace('.', ',') : fmtNum(params[k] as number, d);
  const key = err ? `f19fb.${err}` : `f19.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F19-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f19LiveFeedback(w: F19World, mode: F19Mode, attemptId: string, sink: Sink): void {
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
  // Cablear con la protoboard suelta.
  if (!w.board.secured && Object.values(w.tips).some((x) => x && /^[a-j+-]/.test(x))) once('secure', 'f19.hint.secure');
  // La fuente en corriente constante: algo está casi en cortocircuito.
  if (energizedF19(w) && w.supply.mode === 'CC') once('cc', 'f19.hint.cc');
  // Amperímetro en paralelo antes de encender.
  if (!w.supply.out && topologyF19(w).topo === 'ammeterParallel') once('parallel', 'f19.hint.parallel');
  // Resistor muy caliente.
  if (Object.values(w.comps).some((c) => c.tC > 100 && c.nominal !== w.params.lamp.vRated)) once('hot', 'f19.hint.hot');
}
