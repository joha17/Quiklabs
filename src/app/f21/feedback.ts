/**
 * Retroalimentación de F21: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F21World, SimEvent } from '../../simulation/f21-world/types';
import type { F21Mode } from '../../practices/practice-f21/definition';
import { energizedF21 } from '../../simulation/f21-world/world';
import { t } from '../i18n';
import type { F21Sound } from '../../engine/f21/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F21Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  NEEDLE_MOVING: 'E03', COMPASS_ON_MAGNET: 'E04', GRID_NOT_LEVEL: 'E05', IRON_NEAR_MAP: 'E06', PROBE_IN_MAGNET: 'E09', MAGNET_THROUGH_BOARD: 'E10',
  SITE_CHANGED_WITH_DATA: 'E11', OPEN_CIRCUIT: 'E13', ZERO_COIL_ENERGIZED: 'E14', PROBE_AXIS_OFF: 'E15', WIND_POWERED: 'E16', OVERHEAT_TRIP: 'E17',
  ARC_UNDER_LOAD: 'E18', READ_DURING_RAMP: 'E19', TESLA_OFF: 'E21', NO_SIGNAL: 'E22', NOT_ZEROED: 'E23', ZERO_BIASED: 'E24', ZERO_NEAR_MAGNET: 'E24',
  PROBE_REVERSED: 'E25', PROBE_SATURATED: 'E26', RANGE_NOT_ZEROED: 'E27', READ_WITH_SLEEVE: 'E28', READ_BEFORE_SETTLED: 'E29', DIAL_PARALLAX: 'E30',
  UNSAFE_CLOSE: 'E39',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E16', 'E17', 'E18', 'E39']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_AMMETER', 'INSPECT_COMPASS', 'INSPECT_DIP', 'INSPECT_FRAME', 'INSPECT_MAGNET', 'INSPECT_PROBE', 'INSPECT_REVERSER', 'INSPECT_SPOOL',
  'INSPECT_SUPPLY', 'INSPECT_TESLA', 'INSPECT_THERMO', 'INSPECT_TRAY', 'INSPECT_GRID', 'INSPECT_IRON', 'COMPASS_HOME', 'COMPASS_PLACED', 'COMPASS_READ', 'CURRENT_READ',
  'CURRENT_SET', 'DIP_READ', 'FIELD_READ', 'MAGNET_STORED', 'MAGNET_PLACED', 'MAGNET_MOVED', 'POLARITY_SET', 'RANGE_SET', 'SITE_SET', 'STATION_CLOSED', 'STATION_RESET',
  'TEMPERATURE_READ', 'TURNS_READ', 'TURN_DONE', 'VOLTAGE_SET', 'GRID_LEVELED', 'GRID_UNLEVELED', 'SLEEVE_ON', 'SLEEVE_OFF', 'PROBE_CONNECTED', 'PROBE_DISCONNECTED',
  'TESLA_ON', 'TESLA_OFF', 'SUPPLY_ON', 'SUPPLY_OFF', 'PROBE_ZEROED_ABS', 'PROBE_ZEROED_REL', 'LEAD_CONNECTED', 'LEAD_DISCONNECTED', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['COMPASS_READ', 'DIP_READ', 'FIELD_READ', 'CURRENT_READ', 'TEMPERATURE_READ', 'TURNS_READ']);

const SOUND: Partial<Record<string, F21Sound>> = {
  OVERHEAT_TRIP: 'alert', ARC_UNDER_LOAD: 'alert', UNSAFE_CLOSE: 'alert', PROBE_IN_MAGNET: 'alert', PROBE_CONNECTED: 'click', LEAD_CONNECTED: 'click',
  SUPPLY_ON: 'click', SUPPLY_OFF: 'click', TESLA_ON: 'click', POLARITY_SET: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f21EventFeedback(e: SimEvent, mode: F21Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f21.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f21.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = { deg: 1, ut: 1, a: 2, v: 1, c: 1, x: 1, y: 1, cm: 0, mm: 2, res: 1, bh: 1, bz: 1, trip: 0, n: 0, id: 0, max: 0 };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f21fb.${err}` : `f21.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F21-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f21LiveFeedback(w: F21World, mode: F21Mode, attemptId: string, sink: Sink): void {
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
  // Brújula sobre el tablero sin nivelar: la aguja roza el pivote.
  if (w.compass.onGrid && !w.gridLevel) once('level', 'f21.hint.level');
  // Bobina caliente: conviene bajar la corriente o esperar.
  if (w.coil.tempC > w.params.heat.tripC - 15) once('hot', 'f21.hint.hot');
  // Corriente circulando con el imán sobre el tablero de mapa: dos fuentes a la vez.
  if (energizedF21(w) && w.magnet.onGrid) once('both', 'f21.hint.both');
}
