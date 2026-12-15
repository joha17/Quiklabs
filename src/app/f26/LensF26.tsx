/**
 * Visor de lectura de F26: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). Pantalla del multímetro LCR y pantalla del osciloscopio con las trazas del último
 * registro: el estudiante elige el canal, hace clic en la traza para poner el cursor (tensión en ese instante), pide el
 * período sobre n ciclos o el máximo del n-ésimo lóbulo positivo. La vista de análisis (estación E) dibuja el mismo
 * registro en el plano v_C–i (CH1 contra CH2), sin calcular nada. No corrige nada: una traza recortada se ve recortada
 * y un registro con pocas muestras por ciclo se ve escalonado.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF26 } from './store';
import type { F26Lens } from '../../engine/f26/host';
import type { EyeTargetF26 } from '../../engine/f26/F26Lab3D';
import type { F26World, ReadingF26, ScopeRun } from '../../simulation/f26-world/types';
import { channelF26 } from '../../simulation/f26-world/world';

const LENS_INSTRUMENTS: Record<F26Lens, string[]> = { scope01: ['scope01'], dmm01: ['dmm01'], energy: ['scope01'] };

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F26Lens {
  return sel === 'dmm01' || sel === 'probes01' ? 'dmm01' : 'scope01';
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF26 {
  switch (sel) {
    case 'dmm01':
    case 'probes01':
      return 'dmm01';
    case 'supply01':
      return 'supply01';
    default:
      return 'scope01';
  }
}

/** Base de tiempo con su unidad (s, ms o µs por división). */
const tdivText = (s: number) => (s >= 1 ? `${fmt(s, 0)} s` : s >= 1e-3 ? `${fmt(s * 1000, s < 0.01 ? 1 : 0)} ms` : `${fmt(s * 1e6, 0)} µs`);
const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.min(8, Math.round(-Math.log10(res) + 0.01)));

function Digital({ lines }: { lines: string[] }) {
  return <div className="lens-digital" style={{ fontFamily: 'monospace', background: '#10261a', color: '#7CFC9A', padding: '0.4rem 0.6rem', borderRadius: 6 }}>{lines.map((l) => <div key={l}>{l}</div>)}</div>;
}

function ReadingLine({ r }: { r: ReadingF26 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f26.lens.target.${r.target}`, { defaultValue: r.target })}`;
  const ch = (r.channel ?? '').toUpperCase();
  if (r.kind === 'trace') val += ` · ${t('f26.lens.atT', { t: fmt(r.aux, 5), ch, run: r.run })}`;
  if (r.kind === 'period') val += ` · ${t('f26.lens.cycles', { n: r.aux, ch, run: r.run })}`;
  if (r.kind === 'peak') val += ` · ${t('f26.lens.peakAt', { t: fmt(r.aux, 5), ch, run: r.run })}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f26.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f26.flag.${f.split(':').pop()}`, { defaultValue: f })).join(', ')}</span>}
    </p>
  );
}

const CH_COLOR: Record<string, string> = { ch1: '#f0d36e', ch2: '#6ec8f0' };

/** Trazas del registro sobre la retícula de 10 × 8 divisiones: un clic pone el cursor y registra la tensión. */
function RunTrace({ run, w }: { run: ScopeRun; w: F26World }) {
  const { t } = useTranslation();
  const ctl = () => useF26.getState().stage?.controller;
  const [ch, setCh] = useState<'ch1' | 'ch2'>('ch1');
  const [cycles, setCycles] = useState(3);
  const [n, setN] = useState(1);
  const P = w.params.scope;
  const span = P.divsT * run.tdiv;
  const X = (tt: number) => 8 + (tt / span) * 664;
  const Y = (v: number, c: 'ch1' | 'ch2') => 104 - (v / (run.vdiv[c] * P.divsV)) * 192;
  const data = (['ch1', 'ch2'] as const).map((c) => ({ c, ...channelF26(run, c) })).filter((d) => d.x.length > 1 && run.tips[d.c] !== 'none');
  if (!data.length) return <p className="hint">{t('f26.lens.noRun')}</p>;
  const grid = [];
  for (let i = 0; i <= P.divsT; i++) grid.push(<line key={`v${i}`} x1={8 + i * 66.4} x2={8 + i * 66.4} y1={8} y2={200} stroke="#1d3444" />);
  for (let j = 0; j <= P.divsV; j++) grid.push(<line key={`h${j}`} x1={8} x2={672} y1={8 + j * 24} y2={8 + j * 24} stroke="#1d3444" />);
  const onClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 680;
    const tt = Math.max(0, Math.min(span, ((x - 8) / 664) * span));
    ctl()?.readCursor(ch, tt, run.id);
  };
  const where = (c: 'ch1' | 'ch2') => (c === 'ch1' ? t(`f26.post.${run.tips.ch1}`) : t(`f26.clampAt.${run.tips.ch2}`));
  return (
    <div>
      <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '0.3rem' }}>
        {data.map((d) => <button key={d.c} className={`btn small${ch === d.c ? ' primary' : ''}`} aria-pressed={ch === d.c} onClick={() => setCh(d.c)}>{d.c.toUpperCase()} · {where(d.c)}</button>)}
      </div>
      <svg viewBox="0 0 680 208" role="img" aria-label={t('f26.lens.trace', { run: run.id })} className="lens-svg" style={{ background: '#071018', cursor: 'crosshair' }} onClick={onClick}>
        {grid}
        {data.map((d) => (
          <polyline key={d.c} fill="none" stroke={CH_COLOR[d.c]} strokeWidth={d.c === ch ? 1.8 : 1} opacity={d.c === ch ? 1 : 0.6}
            points={d.x.map((v, i) => (Number.isFinite(v) ? `${X(d.t[i]).toFixed(1)},${Y(v, d.c).toFixed(1)}` : '')).filter(Boolean).join(' ')} />
        ))}
      </svg>
      <p className="hint">{t('f26.lens.run', { run: run.id, tdiv: tdivText(run.tdiv), v1: fmt(run.vdiv.ch1, 2), v2: fmt(run.vdiv.ch2, 2), n: run.ch.ch1.length })}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
        <label>{t('f26.lens.cyclesIn')} <input type="number" min={1} max={20} value={cycles} onChange={(e) => setCycles(Math.max(1, Math.min(20, Math.round(Number(e.target.value) || 1))))} style={{ width: '3.5rem' }} /></label>
        <button className="btn small" onClick={() => ctl()?.readPeriod(ch, cycles, run.id)}>{t('f26.lens.period')}</button>
        <label>{t('f26.lens.lobeIn')} <input type="number" min={1} max={20} value={n} onChange={(e) => setN(Math.max(1, Math.min(20, Math.round(Number(e.target.value) || 1))))} style={{ width: '3.5rem' }} /></label>
        <button className="btn small" onClick={() => ctl()?.readPeak(ch, n, run.id)}>{t('f26.lens.peak')}</button>
      </div>
    </div>
  );
}

/** Plano de fase: v_C (CH1) en x contra la tensión de la pinza (CH2) en y, punto a punto del mismo registro. */
function PhasePlot({ run, w }: { run: ScopeRun; w: F26World }) {
  const { t } = useTranslation();
  const P = w.params.scope;
  const a = channelF26(run, 'ch1');
  const b = channelF26(run, 'ch2');
  const n = Math.min(a.x.length, b.x.length);
  if (n < 2) return <p className="hint">{t('f26.lens.noRun')}</p>;
  const X = (v: number) => 140 + (v / (run.vdiv.ch1 * P.divsV)) * 260;
  const Y = (v: number) => 140 - (v / (run.vdiv.ch2 * P.divsV)) * 260;
  const pts: string[] = [];
  for (let k = 0; k < n; k++) if (Number.isFinite(a.x[k]) && Number.isFinite(b.x[k])) pts.push(`${X(a.x[k]).toFixed(1)},${Y(b.x[k]).toFixed(1)}`);
  return (
    <div>
      <svg viewBox="0 0 280 280" role="img" aria-label={t('f26.lens.phase', { run: run.id })} className="lens-svg" style={{ background: '#071018', maxWidth: 320 }}>
        <line x1={10} x2={270} y1={140} y2={140} stroke="#1d3444" />
        <line x1={140} x2={140} y1={10} y2={270} stroke="#1d3444" />
        <polyline fill="none" stroke="#9be7a8" strokeWidth={1.2} points={pts.join(' ')} />
        <text x={266} y={134} fontSize={11} textAnchor="end" fill="#f0d36e">v_C (CH1)</text>
        <text x={146} y={20} fontSize={11} fill="#6ec8f0">i (CH2)</text>
      </svg>
      <p className="hint">{t('f26.lens.phaseHint', { run: run.id, v1: fmt(run.vdiv.ch1, 2), v2: fmt(run.vdiv.ch2, 2) })}</p>
    </div>
  );
}

function digitalLine(r: ReadingF26): string {
  const d = decimals(r.resolution);
  const ch = (r.channel ?? '').toUpperCase();
  switch (r.kind) {
    case 'trace':
      return `${ch} ${fmt(r.value, d)} V @ ${fmt(r.aux, 5)} s`;
    case 'period':
      return `${ch} T ${fmt(r.value * 1000, 3)} ms (${r.aux} ciclos)`;
    case 'peak':
      return `${ch} pico ${fmt(r.value, d)} V @ ${fmt(r.aux, 5)} s`;
    default:
      return Number.isFinite(r.value) ? `${fmt(r.value, d)} ${r.unit}` : 'O.L';
  }
}

function lastRun(w: F26World): ScopeRun | null {
  const id = w.runOrder[w.runOrder.length - 1];
  return id === undefined ? null : (w.runs[id] ?? null);
}

export function LensF26() {
  const { t } = useTranslation();
  const lens = useF26((s) => s.settings.lens) as F26Lens | null;
  const rt = useF26((s) => s.runtime);
  useF26((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF26 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF26.getState().setSettings({ lens: null });
  const run = lastRun(w);
  const rec = w.recording !== null;
  return (
    <aside className="lens-panel f26-lens" role="dialog" aria-label={t('f26.lens.title')}>
      <header>
        <strong>🔍 {t(`f26.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {lens !== 'energy' && last && <Digital lines={[digitalLine(last)]} />}
      {lens === 'scope01' && run && !rec && <RunTrace key={run.id} run={run} w={w} />}
      {lens === 'energy' && run && !rec && <PhasePlot key={run.id} run={run} w={w} />}
      {lens !== 'dmm01' && (rec || w.scope.armed) && <p className="hint">{t(rec ? 'f26.lens.recording' : 'f26.lens.armed')}</p>}
      {!last && lens !== 'energy' && <p className="hint">{t('f26.lens.none')}</p>}
      {last && lens !== 'energy' && <ReadingLine r={last} />}
      <p className="hint">{t('f26.lens.note')}</p>
    </aside>
  );
}
