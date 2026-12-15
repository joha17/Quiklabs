/**
 * Visor de lectura de F14: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). El dial del émbolo (con paralaje si lo hubo) y la pantalla del registrador con la traza
 * del registro y sus crestas: el estudiante elige qué cresta leer y pide cruces, asentamiento o régimen estacionario.
 * No corrige nada: una cámara sin calibrar muestra su posición equivocada.
 */
import { useTranslation } from 'react-i18next';
import { useF14 } from './store';
import type { F14Lens } from '../../engine/f14/host';
import type { EyeTargetF14 } from '../../engine/f14/F14Lab3D';
import type { F14World, MotionRun, ReadingF14 } from '../../simulation/f14-world/types';
import { crestsF14 } from '../../simulation/f14-world/world';

const LENS_INSTRUMENTS: Record<F14Lens, string[]> = {
  logger01: ['camera01', 'force01', 'logger01'], dial: ['damper01'],
};

/** Vista de lectura para lo seleccionado (el dial del émbolo o el registrador). */
export function lensFor(sel: string | null): F14Lens {
  return sel === 'damper01' ? 'dial' : 'logger01';
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF14 {
  if (sel === 'motor01' || sel === 'ecc01') return 'motor01';
  return lensFor(sel);
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

/** Escala alrededor del valor leído (marcas cada décima, números cada unidad); el índice rojo marca lo que se leyó. */
function ScaleSvg({ v, unit }: { v: number; unit: string }) {
  const px = 9;
  const ticks = [];
  const c0 = Math.floor(v) - 3;
  for (let i = c0 * 10; i <= (c0 + 7) * 10; i++) {
    const x = 20 + (i / 10 - c0) * px * 10;
    const len = i % 10 === 0 ? 26 : i % 5 === 0 ? 18 : 11;
    ticks.push(<line key={i} x1={x} x2={x} y1={10} y2={10 + len} stroke="currentColor" strokeWidth={i % 10 === 0 ? 1.4 : 0.8} />);
    if (i % 10 === 0) ticks.push(<text key={`t${i}`} x={x} y={52} fontSize={11} textAnchor="middle" fill="currentColor">{i / 10}{unit}</text>);
  }
  const xi = 20 + (v - c0) * px * 10;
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

function ReadingLine({ r }: { r: ReadingF14 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f14.lens.target.${r.target}`, { defaultValue: r.target })}`;
  if (r.kind === 'peak' && r.index !== undefined) val += ` · ${t('f14.lens.crestN', { n: r.index, run: r.run })}`;
  if (r.kind === 'steady' && typeof r.freq === 'number') val += ` · ${fmt(r.freq, 2)} Hz · ${fmt(r.phase, 1)}°`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f14.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f14.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

/** Traza del registro con sus crestas numeradas: un clic en una cresta registra su lectura (x, t). */
function RunTrace({ run }: { run: MotionRun }) {
  const { t } = useTranslation();
  const crests = crestsF14(run);
  const pts = run.samples.filter((s) => Number.isFinite(s.x));
  if (pts.length < 2) return <p className="hint">{t('f14.lens.noRun')}</p>;
  const T = Math.max(1, pts[pts.length - 1].t);
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of pts) {
    lo = Math.min(lo, p.x);
    hi = Math.max(hi, p.x);
  }
  const pad = Math.max(0.001, (hi - lo) * 0.12);
  lo -= pad;
  hi += pad;
  const X = (tt: number) => 8 + (tt / T) * 664;
  const Y = (d: number) => 118 - ((d - lo) / (hi - lo)) * 108;
  const ctl = () => useF14.getState().stage?.controller;
  const read = (n: number) => ctl()?.readPeak(n, run.id);
  return (
    <div>
      <svg viewBox="0 0 680 128" role="img" aria-label={t('f14.lens.trace', { run: run.id })} className="lens-svg" style={{ background: '#10261a' }}>
        <polyline fill="none" stroke="#7CFC9A" strokeWidth={1.4} points={pts.map((p) => `${X(p.t).toFixed(1)},${Y(p.x).toFixed(1)}`).join(' ')} />
        {crests.map((c, i) => (
          <g key={i} style={{ cursor: 'pointer' }} onClick={() => read(i + 1)}>
            <circle cx={X(c.t)} cy={Y(c.x)} r={5} fill="#f0d36e" />
            {(i === 0 || (i + 1) % 5 === 0 || i === crests.length - 1) && <text x={X(c.t)} y={Y(c.x) - 8} fontSize={11} fill="#f0d36e" textAnchor="middle">{i + 1}</text>}
          </g>
        ))}
      </svg>
      <p className="hint">{t('f14.lens.crests', { n: crests.length, run: run.id, rate: run.rateHz })}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
        {crests.slice(0, 16).map((_, i) => <button key={i} className="btn small" onClick={() => read(i + 1)}>{i + 1}</button>)}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginTop: '0.3rem' }}>
        {run.releaseT !== null && <button className="btn small" onClick={() => ctl()?.readSpeed(1, run.id)}>{t('f14.lens.speed')}</button>}
        {run.releaseT !== null && <button className="btn small" onClick={() => ctl()?.readSettle(run.id)}>{t('f14.lens.settle')}</button>}
        {run.driven && <button className="btn small" onClick={() => ctl()?.readSteady(run.id)}>{t('f14.lens.steady')}</button>}
      </div>
    </div>
  );
}

function digitalLine(r: ReadingF14): string {
  const d = decimals(r.resolution);
  switch (r.kind) {
    case 'peak':
      return `x ${fmt(r.value, d)} m · t ${fmt(r.aux, 2)} s`;
    case 'speed':
      return `|v| ${fmt(r.value, d)} m/s · t ${fmt(r.aux, 3)} s`;
    case 'settle':
      return `t ${fmt(r.value, d)} s · ${fmt(r.aux, 0)} ×0`;
    case 'steady':
      return `X ${fmt(r.value, d)} m · ${fmt(r.freq, 2)} Hz · δ ${fmt(r.phase, 1)}°`;
    case 'force':
      return `F ${fmt(r.value, d)} N`;
    default:
      return `x ${fmt(r.value, d)} m`;
  }
}

function lastRun(w: F14World): MotionRun | null {
  const id = w.recording ?? w.runOrder[w.runOrder.length - 1];
  return id === undefined || id === null ? null : (w.runs[id] ?? null);
}

export function LensF14() {
  const { t } = useTranslation();
  const lens = useF14((s) => s.settings.lens) as F14Lens | null;
  const rt = useF14((s) => s.runtime);
  useF14((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF14 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF14.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  const run = lastRun(w);
  return (
    <aside className="lens-panel f14-lens" role="dialog" aria-label={t('f14.lens.title')}>
      <header>
        <strong>🔍 {t(`f14.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {lens === 'dial' && ok && <ScaleSvg v={last!.value} unit="" />}
      {lens === 'logger01' && last && <Digital lines={[digitalLine(last)]} />}
      {lens === 'logger01' && run && !w.recording && <RunTrace run={run} />}
      {lens === 'logger01' && w.recording !== null && <p className="hint">{t('f14.lens.recording')}</p>}
      {!last && <p className="hint">{t('f14.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f14.lens.note')}</p>
    </aside>
  );
}
