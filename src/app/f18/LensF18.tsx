/**
 * Visor de lectura de F18: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). Pantallas del multímetro y del electrómetro, la escala del vernier del carro (con el
 * paralaje si lo hubo) y la pantalla del osciloscopio con las trazas del último registro: el estudiante elige el canal,
 * hace clic en la traza para poner el cursor (tensión en ese instante) o pide el instante en que la traza cruza un
 * nivel. No corrige nada: una traza recortada se ve recortada y un registro con pocas muestras se ve escalonado.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF18 } from './store';
import type { F18Lens } from '../../engine/f18/host';
import type { EyeTargetF18 } from '../../engine/f18/F18Lab3D';
import type { F18World, ReadingF18, ScopeRun } from '../../simulation/f18-world/types';
import { channelF18 } from '../../simulation/f18-world/world';

const LENS_INSTRUMENTS: Record<F18Lens, string[]> = {
  scope01: ['scope01', 'ch1p', 'ch2p'], dmm01: ['dmm01'], elec01: ['elec01'], vernier: ['vernier01'],
};

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F18Lens {
  switch (sel) {
    case 'dmm01':
    case 'probes01':
      return 'dmm01';
    case 'elec01':
    case 'cref01':
    case 'battery01':
      return 'elec01';
    case 'plates01':
    case 'feeler01':
    case 'slab01':
      return 'vernier';
    default:
      return 'scope01';
  }
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF18 {
  switch (sel) {
    case 'dmm01':
    case 'probes01':
      return 'dmm01';
    case 'elec01':
    case 'cref01':
    case 'battery01':
      return 'elec01';
    case 'plates01':
    case 'feeler01':
    case 'slab01':
      return 'vernier';
    case 'supply01':
      return 'supply01';
    default:
      return 'scope01';
  }
}

/** Base de tiempo con su unidad (s, ms o µs por división). */
const tdivText = (s: number) => (s >= 1 ? `${fmt(s, 0)} s` : s >= 1e-3 ? `${fmt(s * 1000, 0)} ms` : `${fmt(s * 1e6, 0)} µs`);
const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.min(8, Math.round(-Math.log10(res) + 0.01)));

/** Escala del vernier alrededor de lo leído (mm, números cada milímetro, marcas cada 0,1 mm). */
function ScaleSvg({ v }: { v: number }) {
  const px = 80;
  const ticks = [];
  const c0 = Math.floor(v) - 3;
  for (let i = c0 * 10; i <= (c0 + 8) * 10; i++) {
    const x = 20 + (i / 10 - c0) * px;
    const len = i % 10 === 0 ? 26 : i % 5 === 0 ? 18 : 11;
    ticks.push(<line key={i} x1={x} x2={x} y1={10} y2={10 + len} stroke="currentColor" strokeWidth={i % 10 === 0 ? 1.4 : 0.8} />);
    if (i % 10 === 0) ticks.push(<text key={`t${i}`} x={x} y={52} fontSize={11} textAnchor="middle" fill="currentColor">{i / 10} mm</text>);
  }
  const xi = 20 + (v - c0) * px;
  return (
    <svg viewBox="0 0 680 64" role="img" aria-hidden="true" className="lens-svg">
      <rect x={0} y={8} width={680} height={32} fill="var(--lens-bg, #f3ecd8)" />
      {ticks}
      <polygon points={`${xi},40 ${xi - 6},60 ${xi + 6},60`} fill="#c0392b" />
    </svg>
  );
}

function Digital({ lines }: { lines: string[] }) {
  return <div className="lens-digital" style={{ fontFamily: 'monospace', background: '#10261a', color: '#7CFC9A', padding: '0.4rem 0.6rem', borderRadius: 6 }}>{lines.map((l) => <div key={l}>{l}</div>)}</div>;
}

function ReadingLine({ r }: { r: ReadingF18 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f18.lens.target.${r.target}`, { defaultValue: r.target })}`;
  if (r.kind === 'trace') val += ` · ${t('f18.lens.atT', { t: fmt(r.aux, 4), ch: (r.channel ?? '').toUpperCase(), run: r.run })}`;
  if (r.kind === 'crossing') val += ` · ${t('f18.lens.atLevel', { v: fmt(r.aux, 2), ch: (r.channel ?? '').toUpperCase(), run: r.run })}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f18.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f18.flag.${f.split(':').pop()}`, { defaultValue: f })).join(', ')}</span>}
    </p>
  );
}

const CH_COLOR: Record<string, string> = { ch1: '#f0d36e', ch2: '#6ec8f0' };

/** Trazas del registro sobre la retícula de 10 × 8 divisiones: un clic pone el cursor y registra la tensión. */
function RunTrace({ run, w }: { run: ScopeRun; w: F18World }) {
  const { t } = useTranslation();
  const ctl = () => useF18.getState().stage?.controller;
  const [ch, setCh] = useState<'ch1' | 'ch2'>('ch2');
  const [level, setLevel] = useState('3,16');
  const P = w.params.scope;
  const span = P.divsT * run.tdiv;
  const X = (tt: number) => 8 + (tt / span) * 664;
  const Y = (v: number, c: 'ch1' | 'ch2') => 104 - (v / (run.vdiv[c] * P.divsV)) * 192;
  const data = (['ch1', 'ch2'] as const).map((c) => ({ c, ...channelF18(run, c) })).filter((d) => d.x.length > 1 && run.tips[d.c] !== 'none');
  if (!data.length) return <p className="hint">{t('f18.lens.noRun')}</p>;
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
        {data.map((d) => <button key={d.c} className={`btn small${ch === d.c ? ' primary' : ''}`} aria-pressed={ch === d.c} onClick={() => setCh(d.c)}>{d.c.toUpperCase()} · {run.tips[d.c]}</button>)}
      </div>
      <svg viewBox="0 0 680 208" role="img" aria-label={t('f18.lens.trace', { run: run.id })} className="lens-svg" style={{ background: '#071018', cursor: 'crosshair' }} onClick={onClick}>
        {grid}
        {data.map((d) => (
          <polyline key={d.c} fill="none" stroke={CH_COLOR[d.c]} strokeWidth={d.c === ch ? 1.8 : 1} opacity={d.c === ch ? 1 : 0.6}
            points={d.x.map((v, i) => (Number.isFinite(v) ? `${X(d.t[i]).toFixed(1)},${Y(v, d.c).toFixed(1)}` : '')).filter(Boolean).join(' ')} />
        ))}
      </svg>
      <p className="hint">{t('f18.lens.run', { run: run.id, tdiv: tdivText(run.tdiv), v1: fmt(run.vdiv.ch1, 2), v2: fmt(run.vdiv.ch2, 2), n: run.ch.ch1.length })}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
        <label>{t('f18.lens.level')} <input type="text" inputMode="decimal" size={6} value={level} onChange={(e) => setLevel(e.target.value)} aria-label={t('f18.lens.level')} /> V</label>
        <button className="btn small" disabled={!Number.isFinite(lv)} onClick={() => ctl()?.readCrossing(ch, lv, run.id)}>{t('f18.lens.crossing')}</button>
      </div>
    </div>
  );
}

function digitalLine(r: ReadingF18): string {
  const d = decimals(r.resolution);
  switch (r.kind) {
    case 'trace':
      return `${(r.channel ?? '').toUpperCase()} ${fmt(r.value, d)} V @ ${fmt(r.aux, 4)} s`;
    case 'crossing':
      return `${(r.channel ?? '').toUpperCase()} t ${fmt(r.value, d)} s @ ${fmt(r.aux, 2)} V`;
    case 'charge':
      return `Q ${fmt(r.value, d)} nC`;
    case 'potential':
      return `V ${fmt(r.value, d)} V`;
    default:
      return Number.isFinite(r.value) ? `${fmt(r.value, d)} ${r.unit}` : 'O.L';
  }
}

function lastRun(w: F18World): ScopeRun | null {
  const id = w.runOrder[w.runOrder.length - 1];
  return id === undefined ? null : (w.runs[id] ?? null);
}

export function LensF18() {
  const { t } = useTranslation();
  const lens = useF18((s) => s.settings.lens) as F18Lens | null;
  const rt = useF18((s) => s.runtime);
  useF18((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF18 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF18.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  const run = lastRun(w);
  const rec = w.recording !== null;
  return (
    <aside className="lens-panel f18-lens" role="dialog" aria-label={t('f18.lens.title')}>
      <header>
        <strong>🔍 {t(`f18.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {lens === 'vernier' && ok && <ScaleSvg v={last!.value} />}
      {lens !== 'vernier' && last && <Digital lines={[digitalLine(last)]} />}
      {lens === 'scope01' && run && !rec && <RunTrace key={run.id} run={run} w={w} />}
      {lens === 'scope01' && (rec || w.scope.armed) && <p className="hint">{t(rec ? 'f18.lens.recording' : 'f18.lens.armed')}</p>}
      {!last && <p className="hint">{t('f18.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f18.lens.note')}</p>
    </aside>
  );
}
