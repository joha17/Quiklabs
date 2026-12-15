/**
 * Visor de lectura de F25: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). Pantalla del multímetro y pantalla del osciloscopio con las trazas del último registro:
 * el estudiante elige el canal (CH1 tensión de la sonda diferencial, CH2 corriente de la sonda), hace clic en la traza
 * para poner el cursor (valor en ese instante) o pide el instante en que la traza cruza un nivel. No corrige nada: una
 * traza recortada se ve recortada y un registro con pocas muestras se ve escalonado.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF25 } from './store';
import type { F25Lens } from '../../engine/f25/host';
import type { EyeTargetF25 } from '../../engine/f25/F25Lab3D';
import type { F25World, ReadingF25, ScopeRun } from '../../simulation/f25-world/types';
import { channelF25 } from '../../simulation/f25-world/world';

const LENS_INSTRUMENTS: Record<F25Lens, string[]> = { scope01: ['scope01', 'ch1p', 'ch2c'], dmm01: ['dmm01'] };

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F25Lens {
  return sel === 'dmm01' || sel === 'probes01' ? 'dmm01' : 'scope01';
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF25 {
  if (sel === 'dmm01' || sel === 'probes01') return 'dmm01';
  if (sel === 'supply01') return 'supply01';
  return 'scope01';
}

/** Base de tiempo con su unidad (s, ms o µs por división). */
const tdivText = (s: number) => (s >= 1 ? `${fmt(s, 0)} s` : s >= 1e-3 ? `${fmt(s * 1000, 0)} ms` : `${fmt(s * 1e6, 0)} µs`);
const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.min(8, Math.round(-Math.log10(res) + 0.01)));

function Digital({ lines }: { lines: string[] }) {
  return <div className="lens-digital" style={{ fontFamily: 'monospace', background: '#10261a', color: '#7CFC9A', padding: '0.4rem 0.6rem', borderRadius: 6 }}>{lines.map((l) => <div key={l}>{l}</div>)}</div>;
}

function ReadingLine({ r }: { r: ReadingF25 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f25.lens.target.${r.target}`, { defaultValue: r.target })}`;
  if (r.kind === 'trace') val += ` · ${t('f25.lens.atT', { t: fmt(r.aux, 4), ch: (r.channel ?? '').toUpperCase(), run: r.run })}`;
  if (r.kind === 'crossing') val += ` · ${t('f25.lens.atLevel', { v: fmt(r.aux, 3), unit: r.channel === 'ch2' ? 'A' : 'V', ch: (r.channel ?? '').toUpperCase(), run: r.run })}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f25.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f25.flag.${f.split(':').pop()}`, { defaultValue: f })).join(', ')}</span>}
    </p>
  );
}

const CH_COLOR: Record<string, string> = { ch1: '#f0d36e', ch2: '#6ec8f0' };

/** Trazas del registro sobre la retícula de 10 × 8 divisiones: un clic pone el cursor y registra el valor. */
function RunTrace({ run, w }: { run: ScopeRun; w: F25World }) {
  const { t } = useTranslation();
  const ctl = () => useF25.getState().stage?.controller;
  const [ch, setCh] = useState<'ch1' | 'ch2'>('ch2');
  const [level, setLevel] = useState('');
  const P = w.params.scope;
  const span = P.divsT * run.tdiv;
  const X = (tt: number) => 8 + (tt / span) * 664;
  const Y = (v: number, c: 'ch1' | 'ch2') => 104 - (v / (run.div[c] * P.divsV)) * 192;
  const on = { ch1: run.at !== 'none', ch2: run.plugged };
  const data = (['ch1', 'ch2'] as const).map((c) => ({ c, ...channelF25(run, c) })).filter((d) => d.x.length > 1 && on[d.c]);
  if (!data.length) return <p className="hint">{t('f25.lens.noRun')}</p>;
  const grid = [];
  for (let i = 0; i <= P.divsT; i++) grid.push(<line key={`v${i}`} x1={8 + i * 66.4} x2={8 + i * 66.4} y1={8} y2={200} stroke="#1d3444" />);
  for (let j = 0; j <= P.divsV; j++) grid.push(<line key={`h${j}`} x1={8} x2={672} y1={8 + j * 24} y2={8 + j * 24} stroke="#1d3444" />);
  const onClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 680;
    const tt = Math.max(0, Math.min(span, ((x - 8) / 664) * span));
    ctl()?.readCursor(ch, tt, run.id);
  };
  const lv = Number(level.replace(',', '.'));
  return (
    <div>
      <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '0.3rem' }}>
        {data.map((d) => <button key={d.c} className={`btn small${ch === d.c ? ' primary' : ''}`} aria-pressed={ch === d.c} onClick={() => setCh(d.c)}>{d.c.toUpperCase()} · {t(`f25.lens.chName.${d.c}`, { at: run.at })}</button>)}
      </div>
      <svg viewBox="0 0 680 208" role="img" aria-label={t('f25.lens.trace', { run: run.id })} className="lens-svg" style={{ background: '#071018', cursor: 'crosshair' }} onClick={onClick}>
        {grid}
        {data.map((d) => (
          <polyline key={d.c} fill="none" stroke={CH_COLOR[d.c]} strokeWidth={d.c === ch ? 1.8 : 1} opacity={d.c === ch ? 1 : 0.6}
            points={d.x.map((v, i) => (Number.isFinite(v) ? `${X(d.t[i]).toFixed(1)},${Math.max(2, Math.min(206, Y(v, d.c))).toFixed(1)}` : '')).filter(Boolean).join(' ')} />
        ))}
      </svg>
      <p className="hint">{t('f25.lens.run', { run: run.id, tdiv: tdivText(run.tdiv), v1: fmt(run.div.ch1, 1), a2: fmt(run.div.ch2, 1), n: run.ch.ch1.length })}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
        <label>{t('f25.lens.level')} <input type="text" inputMode="decimal" size={6} value={level} onChange={(e) => setLevel(e.target.value)} aria-label={t('f25.lens.level')} /> {ch === 'ch2' ? 'A' : 'V'}</label>
        <button className="btn small" disabled={!Number.isFinite(lv)} onClick={() => ctl()?.readCrossing(ch, lv, run.id)}>{t('f25.lens.crossing')}</button>
      </div>
    </div>
  );
}

function digitalLine(r: ReadingF25): string {
  const d = decimals(r.resolution);
  switch (r.kind) {
    case 'trace':
      return `${(r.channel ?? '').toUpperCase()} ${fmt(r.value, d)} ${r.unit} @ ${fmt(r.aux, 4)} s`;
    case 'crossing':
      return `${(r.channel ?? '').toUpperCase()} t ${fmt(r.value, d)} s @ ${fmt(r.aux, 3)} ${r.channel === 'ch2' ? 'A' : 'V'}`;
    default:
      return Number.isFinite(r.value) ? `${fmt(r.value, d)} ${r.unit}` : 'O.L';
  }
}

function lastRun(w: F25World): ScopeRun | null {
  const id = w.runOrder[w.runOrder.length - 1];
  return id === undefined ? null : (w.runs[id] ?? null);
}

export function LensF25() {
  const { t } = useTranslation();
  const lens = useF25((s) => s.settings.lens) as F25Lens | null;
  const rt = useF25((s) => s.runtime);
  useF25((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF25 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF25.getState().setSettings({ lens: null });
  const run = lastRun(w);
  const rec = w.recording !== null;
  return (
    <aside className="lens-panel f25-lens" role="dialog" aria-label={t('f25.lens.title')}>
      <header>
        <strong>🔍 {t(`f25.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {last && <Digital lines={[digitalLine(last)]} />}
      {lens === 'scope01' && run && !rec && <RunTrace key={run.id} run={run} w={w} />}
      {lens === 'scope01' && (rec || w.scope.armed) && <p className="hint">{t(rec ? 'f25.lens.recording' : 'f25.lens.armed')}</p>}
      {!last && <p className="hint">{t('f25.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f25.lens.note')}</p>
    </aside>
  );
}
