/**
 * Retroalimentación de F27: primero la consecuencia observable, luego la causa y la recuperación (los mismos textos
 * del informe). En evaluación solo se muestran la seguridad y los hechos observables. Nunca completa cálculos ni dice
 * qué valor debió leerse.
 */
import type { F27World, SimEvent } from '../../simulation/f27-world/types';
import type { F27Mode } from '../../practices/practice-f27/definition';
import { t } from '../i18n';
import type { F27Sound } from '../../engine/f27/host';

interface Sink {
  toast(level: 'info' | 'warn' | 'alert' | 'critical', text: string): void;
  caption(text: string): void;
  stage: { audio: { play(n: F27Sound): void } } | null;
  settings: { captions: boolean };
}

/** Evento del dominio → error de técnica cuyo texto explica la causa y la recuperación. */
export const EVENT_ERR: Record<string, string> = {
  NO_SOURCE: 'E01', NO_SIGNAL: 'E02', LCR_NOT_ZEROED: 'E03', PROBE_INVERTED: 'E04', SCOPE_CLIPPED: 'E05', CONFIG_DURING_RUN: 'E06', READ_BEFORE_STABLE: 'E06',
  ATTEN_MISMATCH: 'E07', PART_DROPPED: 'E13', FORCED_FIXED: 'E14', BENCH_CONTACT: 'E15', SLOT_TAKEN: 'E16', PART_KNOCKED: 'E17', TOUCH_LIVE: 'E18',
  UNSAFE_CLOSE: 'E19', R_PARALLEL: 'E21', NO_CAPACITOR: 'E22', NO_INDUCTOR: 'E23', AMMETER_PARALLEL: 'E24', GROUND_SHORT: 'E24', METER_SHORT: 'E24',
  SWEEP_TOO_FAST: 'E25', R_OVERPOWER: 'E28', NO_REFERENCE: 'E30', VOLTMETER_SERIES: 'E31', CAP_CHARGED: 'E33', CAP_LIVE: 'E34', HIGH_R: 'E35',
  CORE_SATURATED: 'E36', CONNECTOR_OVERLAP: 'E38', PAUSED_POWERED: 'E40', WRONG_ROW: 'E41', GROUND_NODE: 'E42', POLARIZED_AC: 'E44', ALIASED: 'E45',
};

/** Errores de técnica que en evaluación no se explican en vivo (quedan para el informe); la seguridad siempre se muestra. */
const SAFETY_ERRS = new Set(['E18', 'E19', 'E24', 'E28', 'E33', 'E34', 'E40', 'E44']);

/** Eventos informativos que sí se muestran (los demás INFO son silenciosos). */
export const SHOW_INFO = new Set([
  'WORK_STARTED', 'INSPECT_GENERATOR', 'INSPECT_SCOPE', 'INSPECT_BOARD', 'INSPECT_LEAD', 'INSPECT_KEY', 'INSPECT_RESISTOR', 'INSPECT_INDUCTOR', 'INSPECT_CAPACITOR',
  'INSPECT_JUMPER', 'INSPECT_LCR', 'INSPECT_MULTIMETER', 'INSPECT_LEADS', 'INSPECT_SCOPEPROBE', 'INSPECT_GROUNDCLIP', 'PART_PLACED', 'PART_REMOVED', 'LEAD_PLACED',
  'KEY_DOWN', 'KEY_UP', 'GEN_ON', 'GEN_OFF', 'MODE_SINE', 'MODE_SQUARE', 'OUT_50', 'OUT_LOW', 'GEN_READ', 'SCOPE_ARMED', 'SCOPE_RUNNING', 'SCOPE_TRIGGERED',
  'SCOPE_STOPPED', 'VPP_READ', 'FREQ_READ', 'PHASE_READ', 'CURSOR_READ', 'LCR_ZEROED', 'LCR_READ', 'METER_READ', 'BLOCK_CLEARED', 'STATION_CLOSED',
]);

/** Lecturas: en evaluación no se repite el valor en un aviso (solo queda en la lista de lecturas). */
const READ_EVENTS = new Set(['GEN_READ', 'VPP_READ', 'FREQ_READ', 'PHASE_READ', 'CURSOR_READ', 'LCR_READ', 'METER_READ']);

const SOUND: Partial<Record<string, F27Sound>> = {
  GEN_TRIPPED: 'alert', R_BURNED: 'alert', GROUND_SHORT: 'alert', METER_SHORT: 'alert', TOUCH_LIVE: 'alert', GEN_ON: 'click', GEN_OFF: 'click', KEY_DOWN: 'click',
  PART_PLACED: 'click', LEAD_PLACED: 'click', SCOPE_TRIGGERED: 'click', LCR_ZEROED: 'click',
};

const fmtNum = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function f27EventFeedback(e: SimEvent, mode: F27Mode, sink: Sink): void {
  const err = e.severity === 'INFO' ? undefined : EVENT_ERR[e.code];
  const snd = SOUND[e.code] ?? (e.severity === 'CRITICAL' || e.severity === 'ALERT' ? 'alert' : undefined);
  if (snd) sink.stage?.audio.play(snd);
  if (mode === 'EVALUATION' && err && !SAFETY_ERRS.has(err)) return;
  if (e.severity === 'INFO' && !SHOW_INFO.has(e.code)) return;
  if (mode === 'EVALUATION' && READ_EVENTS.has(e.code)) return;
  const params: Record<string, unknown> = { ...(e.params ?? {}) };
  if (typeof params.cmd === 'string') params.cmd = t(`f27.cmdName.${params.cmd}`);
  for (const k of ['inst', 'target'] as const) {
    if (typeof params[k] === 'string') {
      const key = `f27.obj.${params[k]}`;
      const tr = t(key);
      if (tr !== key) params[k] = tr;
    }
  }
  // Decimales de cada lectura: los de su instrumento (V con 3, grados con 1, el resto con 4 cifras significativas).
  const v = params.v;
  const sigDec = (x: number, n: number) => (x === 0 || !Number.isFinite(x) ? 0 : Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(x)))));
  const vDec = typeof v !== 'number' ? 3 : params.unit === '°' ? 1 : params.unit === 'V' || params.unit === undefined ? 3 : sigDec(v, params.unit === 'Hz' ? 5 : 4);
  const dec: Record<string, number> = { v: vDec, s: 5, run: 0, n: 0 };
  if (typeof params.slot === 'string') params.slot = t(`f27.slot.${params.slot}`);
  if (typeof params.id === 'string') {
    const tr = t(`f27.obj.${params.id}`);
    if (tr !== `f27.obj.${params.id}`) params.id = tr;
  }
  for (const [k, d] of Object.entries(dec)) if (typeof params[k] === 'number') params[k] = fmtNum(params[k] as number, d);
  const key = err ? `f27fb.${err}` : `f27.ev.${e.code}`;
  const text = t(key, params);
  if (text === key) return;
  const level = e.severity === 'CRITICAL' ? 'critical' : e.severity === 'ALERT' ? 'alert' : e.severity === 'WARN' ? 'warn' : 'info';
  sink.toast(level, err ? `F27-${err} · ${text}` : text);
  if (snd && (e.severity === 'CRITICAL' || e.severity === 'ALERT')) sink.caption(t(`p4.cap.${snd}`));
}

const fired = new Set<string>();
let firedFor = '';

/** Observaciones en vivo (práctica y guiado), una vez por situación y por intento. */
export function f27LiveFeedback(w: F27World, mode: F27Mode, attemptId: string, sink: Sink): void {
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
  if (w.scope.armed && (w.scope.ch1.tip === 'none' || w.scope.ground === 'none')) once('probes', 'f27.hint.probes');
  // Generador encendido con el lazo incompleto (algún zócalo en serie vacío).
  if (w.gen.on && (['in', 's1', 's2', 's3'] as const).some((k) => !w.slots[k]) && w.meter.leads !== 'in') once('open', 'f27.hint.openLoop');
  // Salida de baja impedancia: saca los 50 Ω del lazo y puede disparar la protección.
  if (w.gen.on && w.gen.outZ === 'low') once('lowz', 'f27.hint.lowZ');
}
