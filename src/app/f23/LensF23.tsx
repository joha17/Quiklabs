/**
 * Visor de lectura de F23: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). La pantalla del registrador muestra V(t) y la posición x(t) del último registro, con
 * los lóbulos sombreados y las marcas de entrada y salida (±20 cm del centro de la bobina); el estudiante pide el pico,
 * el área de un lóbulo, la rapidez o ∫V² dt. La pantalla del óhmetro muestra la última resistencia. No corrige nada: un
 * registro sin cero muestra su corrimiento y un registro con muestreo pobre, sus escalones.
 */
import { useTranslation } from 'react-i18next';
import { useF23 } from './store';
import type { F23Lens } from '../../engine/f23/host';
import type { EyeTargetF23 } from '../../engine/f23/F23Lab3D';
import type { CoilId, F23World, InductionRun, ReadingF23 } from '../../simulation/f23-world/types';
import { channelsF23, lobesF23 } from '../../simulation/f23-world/world';

const LENS_INSTRUMENTS: Record<F23Lens, string[]> = { logger01: ['logger01', 'encoder01'], ohm01: ['ohm01'] };

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F23Lens {
  return sel === 'ohm01' ? 'ohm01' : 'logger01';
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF23 {
  switch (sel) {
    case 'ohm01':
      return 'ohm01';
    case 'load01':
      return 'load01';
    case 'cart01':
    case 'magnet01':
      return 'cart01';
    case 'stand_mid':
    case 'coilA':
    case 'coilB':
    case 'coilC':
      return 'stand_mid';
    default:
      return 'logger01';
  }
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

function Digital({ lines }: { lines: string[] }) {
  return <div className="lens-digital" style={{ fontFamily: 'monospace', background: '#10261a', color: '#7CFC9A', padding: '0.4rem 0.6rem', borderRadius: 6 }}>{lines.map((l) => <div key={l}>{l}</div>)}</div>;
}

function ReadingLine({ r }: { r: ReadingF23 }) {
  const { t } = useTranslation();
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {digitalLine(r)} <span className="hint">({t('f23.lens.res', { res: r.resolution.toExponential(0) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f23.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

/** Trazas del registro: V(t) en verde con los lóbulos sombreados y x(t) en ámbar; botones de lectura. */
function RunTrace({ run }: { run: InductionRun }) {
  const { t } = useTranslation();
  const ctl = () => useF23.getState().stage?.controller;
  const d = channelsF23(run);
  const n = d.t.length;
  if (n < 2) return <p className="hint">{t('f23.lens.noRun')}</p>;
  const t0 = d.t[0];
  const T = Math.max(1e-6, d.t[n - 1] - t0);
  let hi = 1e-9;
  let xMin = Infinity;
  let xMax = -Infinity;
  for (let i = 0; i < n; i++) {
    if (Number.isFinite(d.V[i])) hi = Math.max(hi, Math.abs(d.V[i]));
    if (Number.isFinite(d.x[i])) {
      xMin = Math.min(xMin, d.x[i]);
      xMax = Math.max(xMax, d.x[i]);
    }
  }
  const X = (tt: number) => 8 + ((tt - t0) / T) * 664;
  const Y = (v: number) => 74 - (v / hi) * 62;
  const Yx = (v: number) => 140 - ((v - xMin) / Math.max(1e-6, xMax - xMin)) * 128;
  const stride = Math.max(1, Math.floor(n / 1400));
  const poly = (vals: number[], f: (v: number) => number) => {
    const pts: string[] = [];
    for (let i = 0; i < n; i += stride) if (Number.isFinite(vals[i])) pts.push(`${X(d.t[i]).toFixed(1)},${f(vals[i]).toFixed(1)}`);
    return pts.join(' ');
  };
  const lobes = lobesF23(run).slice(0, 4);
  return (
    <div>
      <svg viewBox="0 0 680 148" role="img" aria-label={t('f23.lens.trace', { run: run.id })} className="lens-svg" style={{ background: '#10261a' }}>
        {lobes.map((l, i) => {
          const pts = [`${X(d.t[l.i0]).toFixed(1)},74`];
          for (let k = l.i0; k <= l.i1; k += Math.max(1, Math.floor((l.i1 - l.i0) / 200))) if (Number.isFinite(d.V[k])) pts.push(`${X(d.t[k]).toFixed(1)},${Y(d.V[k]).toFixed(1)}`);
          pts.push(`${X(d.t[l.i1]).toFixed(1)},74`);
          return <polygon key={i} points={pts.join(' ')} fill={l.sign > 0 ? 'rgba(110,240,138,0.18)' : 'rgba(240,138,110,0.22)'} />;
        })}
        <line x1={8} x2={672} y1={74} y2={74} stroke="#24402e" />
        {Number.isFinite(xMin) && xMax > xMin && <polyline fill="none" stroke="#f0d36e" strokeWidth={1} points={poly(d.x, Yx)} />}
        <polyline fill="none" stroke="#7CFC9A" strokeWidth={1.4} points={poly(d.V, Y)} />
        {lobes.map((l, i) => <text key={`t${i}`} x={X(d.t[Math.round((l.i0 + l.i1) / 2)])} y={l.sign > 0 ? 10 : 144} fontSize={11} fill="#e8edf1" textAnchor="middle">{i + 1}</text>)}
      </svg>
      <p className="hint">{t('f23.lens.run', { run: run.id, rate: run.rateHz, ms: fmt(T * 1000, 0) })}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
        <button className="btn small" onClick={() => ctl()?.readPeak(1, run.id)}>{t('f23.lens.peakMax')}</button>
        <button className="btn small" onClick={() => ctl()?.readPeak(-1, run.id)}>{t('f23.lens.peakMin')}</button>
        <button className="btn small" onClick={() => ctl()?.readArea(1, run.id)}>{t('f23.lens.area', { n: 1 })}</button>
        <button className="btn small" onClick={() => ctl()?.readArea(2, run.id)}>{t('f23.lens.area', { n: 2 })}</button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginTop: '0.3rem' }}>
        {(['coil', 'in', 'out'] as const).map((at) => <button key={at} className="btn small" onClick={() => ctl()?.readSpeed(at, run.id)}>{t(`f23.lens.speed_${at}`)}</button>)}
        <button className="btn small" onClick={() => ctl()?.readEnergy(run.id)}>{t('f23.lens.energy')}</button>
      </div>
    </div>
  );
}

function digitalLine(r: ReadingF23): string {
  const d = r.kind === 'energy' ? 6 : decimals(r.resolution);
  switch (r.kind) {
    case 'peak':
      return `ε${(r.sign ?? 1) > 0 ? '+' : '−'} ${fmt(r.value, d)} V`;
    case 'area':
      return `∫V dt (lóbulo ${r.lobe}) ${fmt(r.value, d)} V·s`;
    case 'speed':
      return `v (${r.at}) ${fmt(r.value, d)} m/s`;
    case 'energy':
      return `∫V² dt ${fmt(r.value, d)} V²·s`;
    case 'resistance':
      return `R ${fmt(r.value, d)} Ω${r.target ? ` · bobina ${String(r.target).slice(-1)}` : ''}`;
    default:
      return `${fmt(r.value, d)} ${r.unit}`;
  }
}

function lastRun(w: F23World): InductionRun | null {
  const id = w.recording ?? w.runOrder[w.runOrder.length - 1];
  return id === undefined || id === null ? null : (w.runs[id] ?? null);
}

export function LensF23() {
  const { t } = useTranslation();
  const lens = useF23((s) => s.settings.lens) as F23Lens | null;
  const rt = useF23((s) => s.runtime);
  useF23((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF23 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF23.getState().setSettings({ lens: null });
  const run = lastRun(w);
  const ctl = () => useF23.getState().stage?.controller;
  return (
    <aside className="lens-panel f23-lens" role="dialog" aria-label={t('f23.lens.title')}>
      <header>
        <strong>🔍 {t(`f23.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {last && <Digital lines={[digitalLine(last)]} />}
      {lens === 'logger01' && run && w.recording === null && <RunTrace run={run} />}
      {lens === 'logger01' && w.recording !== null && <p className="hint">{t('f23.lens.recording')}</p>}
      {lens === 'ohm01' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
          <button className="btn small" onClick={() => ctl()?.send({ type: 'nullOhmmeter' })}>{t('f23.act.nullOhm')}</button>
          {(['coilA', 'coilB', 'coilC'] as CoilId[]).map((c) => <button key={c} className="btn small" onClick={() => ctl()?.measure(c)}>{t('f23.act.measure', { coil: c.slice(-1) })}</button>)}
        </div>
      )}
      {!last && <p className="hint">{t('f23.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f23.lens.note')}</p>
    </aside>
  );
}
