/**
 * Retroalimentación de F17: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F17World, SimEvent } from '../../simulation/f17-world/types';
import type { F17Mode } from '../../practices/practice-f17/definition';
import { energizedF17 } from '../../simulation/f17-world/world';
import { t } from '../i18n';
import type { F17Sound } from '../../engine/f17/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F17Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  SPHERES_TOUCH: 'E03', METER_SHORT: 'E04', POLARITY_REVERSED: 'E05', TIP_OFF_PAPER: 'E06', BOUNDARY_CHANGED_LIVE: 'E07', NOT_ZEROED: 'E11', TEST_CHARGE_LARGE: 'E12',
  NO_REFERENCE: 'E13', SAME_NET: 'E15', TIP_NOT_PRESSED: 'E16', READ_WHILE_MOVING: 'E17', SUPPLY_OVERVOLTAGE: 'E18', PROBE_NOT_ZEROED: 'E21', SENSOR_SATURATED: 'E22',
  NO_SIGNAL: 'E23', LOW_RATE: 'E24', VIEW_OCCLUDED: 'E25', SENSOR_TILTED: 'E26', SENSOR_UNCALIBRATED: 'E27', SUPPORT_DRIFT: 'E28', RULER_PARALLAX: 'E29',
  READ_BEFORE_STABLE: 'E30', READ_AFTER_IMPACT: 'E39', UNSAFE_DISMANTLE: 'E40',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E04', 'E18', 'E40']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'PPE_OK', 'INSPECTED', 'INSPECT_GENERATOR', 'INSPECT_WAND', 'INSPECT_GROUND', 'INSPECT_BASE', 'INSPECT_FORCE', 'INSPECT_SPHERE', 'INSPECT_RULER', 'INSPECT_CALIPER',
  'INSPECT_SHIELD', 'INSPECT_CALMASS', 'INSPECT_BOARD', 'INSPECT_BEAD', 'INSPECT_PROBE', 'INSPECT_VPROBE', 'INSPECT_ELECTROMETER', 'INSPECT_PROBEMETER', 'INSPECT_PAPER',
  'INSPECT_ELECTRODE', 'INSPECT_TIP', 'INSPECT_SUPPLY', 'INSPECT_METER', 'CHARGE_SET', 'SPHERE_CHARGED', 'SPHERE_GROUNDED', 'FORCE_CONNECTED', 'FORCE_DISCONNECTED',
  'SENSOR_SECURED', 'SENSOR_RELEASED', 'FORCE_ZEROED', 'CALMASS_ON', 'CALMASS_OFF', 'FORCE_CALIBRATED', 'FORCE_RANGE_SET', 'FORCE_RATE_SET', 'SHIELD_IN', 'SHIELD_OUT',
  'SOURCE_PLACED', 'SOURCE_REMOVED', 'PROBE_CONNECTED', 'PROBE_DISCONNECTED', 'PROBE_ZEROED', 'ELECTROMETER_GROUNDED', 'ELECTROMETER_FLOATING', 'LEAD_CONNECTED',
  'LEAD_DISCONNECTED', 'COM_CONNECTED', 'COM_DISCONNECTED', 'SUPPLY_ON', 'SUPPLY_OFF', 'METER_MODE_SET', 'METER_ZEROED', 'FORCE_READ', 'RULER_READ', 'GAP_READ',
  'PROBE_READ', 'POTENTIAL_READ', 'SUPPLY_READ', 'VOLTAGE_READ', 'STATION_CLOSED', 'STATION_RESET', 'TEACHER_RESUME',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['FORCE_READ', 'RULER_READ', 'GAP_READ', 'PROBE_READ', 'POTENTIAL_READ', 'SUPPLY_READ', 'VOLTAGE_READ']);

const SOUND: Partial<Record<string, F17Sound>> = {
  METER_SHORT: 'alert', SUPPLY_OVERVOLTAGE: 'alert', UNSAFE_DISMANTLE: 'alert', CARRIAGE_IMPACT: 'alert', SPHERES_TOUCH: 'alert', FORCE_CONNECTED: 'click', PROBE_CONNECTED: 'click',
  SENSOR_SECURED: 'click', SUPPLY_ON: 'click', SUPPLY_OFF: 'click', SPHERE_CHARGED: 'click', SPHERE_GROUNDED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f17EventFeedback(e: SimEvent, mode: F17Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f17.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f17.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  const dec: Record<string, number> = { nc: 1, mn: e.code === 'FORCE_READ' || e.code === 'PROBE_READ' ? 4 : 1, v: e.code === 'POTENTIAL_READ' ? 0 : 2, cm: e.code === 'GAP_READ' || e.code === 'INSPECT_CALIPER' ? 2 : 1, mm: 0, mg: 0, hz: 0, min: 0, max: 0 };
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f17fb.${err}` : `f17.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F17-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f17LiveFeedback(w: F17World, mode: F17Mode, attemptId: string, sink: Sink): void {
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
  // Soporte del sensor sin trabar con las esferas cargadas: la fuerza lo corre.
  if (!w.force.secured && Math.abs(w.coulomb.driftCm) > 0.05) once('secure', 'f17.hint.secure');
  // Fuente encendida con el voltímetro en modo corriente.
  if (w.supply.on && w.meter.mode === 'A') once('ammeter', 'f17.hint.ammeter');
  // Esferas cargadas muy cerca: la carga puntual deja de valer.
  if (Math.abs(w.q.A) > 0.5e-9 && w.coulomb.railCm - w.coulomb.driftCm < 5) once('close', 'f17.hint.close');
  // Carga de prueba grande frente a las fuentes.
  if (Math.abs(w.q.probe) > 10e-9) once('bigTest', 'f17.hint.bigTest');
  void energizedF17;
}
