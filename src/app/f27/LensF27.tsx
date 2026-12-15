/**
 * Visor de lectura de F27: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). Pantallas del generador, del medidor LCR y del multímetro, y la pantalla del
 * osciloscopio con las trazas del último registro: el estudiante elige el canal y pide las mediciones automáticas
 * (Vpp, frecuencia, desfase respecto de CH1) o hace clic en la traza para poner el cursor (tensión en ese instante).
 * No corrige nada: una traza recortada se ve recortada y un registro con pocas muestras se ve escalonado.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF27 } from './store';
import type { F27Lens } from '../../engine/f27/host';
import type { EyeTargetF27 } from '../../engine/f27/F27Lab3D';
import type { F27World, ReadingF27, ScopeRun } from '../../simulation/f27-world/types';
import { channelF27 } from '../../simulation/f27-world/world';

const LENS_INSTRUMENTS: Record<F27Lens, string[]> = { gen01: ['gen01'], scope01: ['scope01'], lcr01: ['lcr01'], dmm01: ['dmm01'] };

/** Vista de lectura (de frente) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF27 {
  switch (sel) {
    case 'dmm01':
    case 'leads01':
      return 'dmm01';
    case 'lcr01':
      return 'lcr01';
    case 'gen01':
    case 'lead01':
      return 'gen01';
    default:
      return 'scope01';
  }
}

export const lensFor = (sel: string | null): F27Lens => eyeTargetFor(sel);

/** Base de tiempo con su unidad (ms o µs por división). */
const tdivText = (s: number) => (s >= 1e-3 ? `${fmt(s * 1000, s < 1e-2 ? 1 : 0)} ms` : `${fmt(s * 1e6, 0)} µs`);
const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.min(8, Math.round(-Math.log10(res) + 0.01)));

function Digital({ lines }: { lines: string[] }) {
  return <div className="lens-digital" style={{ fontFamily: 'monospace', background: '#10261a', color: '#7CFC9A', padding: '0.4rem 0.6rem', borderRadius: 6 }}>{lines.map((l) => <div key={l}>{l}</div>)}</div>;
}

function ReadingLine({ r }: { r: ReadingF27 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f27.obj.${r.target}`, { defaultValue: r.target })}`;
  if (r.channel) val += ` · ${r.channel.toUpperCase()}`;
  if (r.run !== undefined) val += ` · ${t('f27.lens.runN', { run: r.run })}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {t(`f27.kindR.${r.kind}`)} {val} <span className="hint">({t('f27.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f27.flag.${f.split(':').pop()}`, { defaultValue: f })).join(', ')}</span>}
    </p>
  );
}

const CH_COLOR: Record<string, string> = { ch1: '#f0d36e', ch2: '#6ec8f0' };

/** Trazas del registro sobre la retícula de 10 × 8 divisiones: un clic pone el cursor y registra la tensión. */
function RunTrace({ run, w }: { run: ScopeRun; w: F27World }) {
  const { t } = useTranslation();
  const ctl = () => useF27.getState().stage?.controller;
  const [ch, setCh] = useState<'ch1' | 'ch2'>('ch1');
  const P = w.params.scope;
  const span = P.divsT * run.tdiv;
  const X = (tt: number) => 8 + (tt / span) * 664;
  const Y = (v: number, c: 'ch1' | 'ch2') => Math.max(8, Math.min(200, 104 - (v / (run.vdiv[c] * P.divsV)) * 192));
  const data = (['ch1', 'ch2'] as const).map((c) => ({ c, ...channelF27(run, c) })).filter((d) => d.x.length > 1 && run.tips[d.c] !== 'none');
  if (!data.length) return <p className="hint">{t('f27.lens.noRun')}</p>;
  const sel = data.some((d) => d.c === ch) ? ch : data[0].c;
  const grid = [];
  for (let i = 0; i <= P.divsT; i++) grid.push(<line key={`v${i}`} x1={8 + i * 66.4} x2={8 + i * 66.4} y1={8} y2={200} stroke="#1d3444" />);
  for (let j = 0; j <= P.divsV; j++) grid.push(<line key={`h${j}`} x1={8} x2={672} y1={8 + j * 24} y2={8 + j * 24} stroke="#1d3444" />);
  const onClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 680;
    const tt = Math.max(0, Math.min(span, ((x - 8) / 664) * span));
    ctl()?.readCursor(sel, tt, run.id);
  };
  return (
    <div>
      <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '0.3rem' }}>
        {data.map((d) => <button key={d.c} className={`btn small${sel === d.c ? ' primary' : ''}`} aria-pressed={sel === d.c} onClick={() => setCh(d.c)}>{d.c.toUpperCase()} · {run.tips[d.c]}</button>)}
      </div>
      <svg viewBox="0 0 680 208" role="img" aria-label={t('f27.lens.trace', { run: run.id })} className="lens-svg" style={{ background: '#071018', cursor: 'crosshair' }} onClick={onClick}>
        {grid}
        {data.map((d) => (
          <polyline key={d.c} fill="none" stroke={CH_COLOR[d.c]} strokeWidth={d.c === sel ? 1.8 : 1} opacity={d.c === sel ? 1 : 0.6}
            points={d.x.map((v, i) => (Number.isFinite(v) ? `${X(d.t[i]).toFixed(1)},${Y(v, d.c).toFixed(1)}` : '')).filter(Boolean).join(' ')} />
        ))}
      </svg>
      <p className="hint">{t('f27.lens.run', { run: run.id, tdiv: tdivText(run.tdiv), v1: fmt(run.vdiv.ch1, 2), v2: fmt(run.vdiv.ch2, 2), n: run.ch.ch1.length })}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
        {(['vpp', 'freq', 'phase'] as const).map((q) => (
          <button key={q} className="btn small" onClick={() => ctl()?.measure(sel, q, run.id)}>{t(`f27.lens.measure.${q}`)}</button>
        ))}
      </div>
    </div>
  );
}

function digitalLine(r: ReadingF27): string {
  const d = decimals(r.resolution);
  switch (r.kind) {
    case 'trace':
      return `${(r.channel ?? '').toUpperCase()} ${fmt(r.value, d)} V @ ${fmt(r.aux, 5)} s`;
    case 'lcrL':
    case 'lcrC':
      return `${fmt(r.value, d)} ${r.unit} · Rs ${fmt(r.aux, 2)} Ω`;
    case 'gen':
      return `${fmt(r.value, d)} Hz · ${fmt(r.aux, 2)} Vpp`;
    case 'vac':
    case 'aac':
      return Number.isFinite(r.value) ? `${fmt(r.value, d)} ${r.unit}~` : 'O.L';
    default:
      return Number.isFinite(r.value) ? `${fmt(r.value, d)} ${r.unit}` : 'O.L';
  }
}

function lastRun(w: F27World): ScopeRun | null {
  const id = w.runOrder[w.runOrder.length - 1];
  return id === undefined ? null : (w.runs[id] ?? null);
}

export function LensF27() {
  const { t } = useTranslation();
  const lens = useF27((s) => s.settings.lens) as F27Lens | null;
  const rt = useF27((s) => s.runtime);
  useF27((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF27 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF27.getState().setSettings({ lens: null });
  const run = lastRun(w);
  const rec = w.recording !== null;
  return (
    <aside className="lens-panel f27-lens" role="dialog" aria-label={t('f27.lens.title')}>
      <header>
        <strong>🔍 {t(`f27.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {last && <Digital lines={[digitalLine(last)]} />}
      {lens === 'scope01' && run && !rec && <RunTrace key={run.id} run={run} w={w} />}
      {lens === 'scope01' && (rec || w.scope.armed) && <p className="hint">{t(rec ? 'f27.lens.recording' : 'f27.lens.armed')}</p>}
      {!last && <p className="hint">{t('f27.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f27.lens.note')}</p>
    </aside>
  );
}
