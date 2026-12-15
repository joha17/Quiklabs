/**
 * Visor de lectura de F16: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). La regla, la probeta y el termómetro (con paralaje si lo hubo), las pantallas de la
 * balanza y del medidor de sondas, y la pantalla del registrador con las tres trazas del último registro y el
 * instante del acople: el estudiante elige el canal y pide el retardo o la temperatura final. No corrige nada: una
 * sonda sin calibrar muestra su valor corrido y un registro con muestreo pobre muestra escalones.
 */
import { useTranslation } from 'react-i18next';
import { useF16 } from './store';
import type { F16Lens } from '../../engine/f16/host';
import type { EyeTargetF16 } from '../../engine/f16/F16Lab3D';
import type { CondRun, F16World, ReadingF16, TcId } from '../../simulation/f16-world/types';
import { channelF16 } from '../../simulation/f16-world/world';

const LENS_INSTRUMENTS: Record<F16Lens, string[]> = {
  logger01: ['logger01'], ruler: ['ruler01'], balance01: ['balance01'], thermo01: ['thermo01'], cyl01: ['cyl01'], meter01: ['probe1', 'probe2'],
};

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F16Lens {
  switch (sel) {
    case 'balance01':
    case 'cup01':
      return 'balance01';
    case 'thermo01':
    case 'bath01':
    case 'hotplate01':
      return 'thermo01';
    case 'cyl01':
    case 'jug01':
      return 'cyl01';
    case 'meter01':
    case 'probe1':
    case 'probe2':
      return 'meter01';
    case 'ruler01':
    case 'tc1':
    case 'tc2':
    case 'tc3':
      return 'ruler';
    default:
      return 'logger01';
  }
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF16 {
  switch (sel) {
    case 'tc1':
    case 'ruler:tc1':
    case 'ruler01':
      return 'ruler:tc1';
    case 'tc2':
    case 'ruler:tc2':
      return 'ruler:tc2';
    case 'tc3':
    case 'ruler:tc3':
      return 'ruler:tc3';
    case 'balance01':
    case 'cup01':
      return 'balance01';
    case 'thermo01':
    case 'bath01':
    case 'hotplate01':
      return 'thermo01';
    case 'cyl01':
    case 'jug01':
      return 'cyl01';
    case 'meter01':
    case 'probe1':
    case 'probe2':
      return 'meter01';
    default:
      return 'logger01';
  }
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

/** Escala alrededor del valor leído (marcas por resolución, números cada 10 marcas); el índice rojo marca lo leído. */
function ScaleSvg({ v, step, unit }: { v: number; step: number; unit: string }) {
  const px = 9;
  const ticks = [];
  const major = step * 10;
  const c0 = Math.floor(v / major) * major - 3 * major;
  for (let i = 0; i <= 70; i++) {
    const val = c0 + i * step;
    const x = 20 + i * px;
    const isMajor = i % 10 === 0;
    const len = isMajor ? 26 : i % 5 === 0 ? 18 : 11;
    ticks.push(<line key={i} x1={x} x2={x} y1={10} y2={10 + len} stroke="currentColor" strokeWidth={isMajor ? 1.4 : 0.8} />);
    if (isMajor) ticks.push(<text key={`t${i}`} x={x} y={52} fontSize={11} textAnchor="middle" fill="currentColor">{fmt(val, decimals(major))}{unit}</text>);
  }
  const xi = 20 + ((v - c0) / step) * px;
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

function ReadingLine({ r }: { r: ReadingF16 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f16.lens.target.${r.target}`, { defaultValue: r.target })}`;
  if (r.channel) val += ` · ${t('f16.lens.channel', { ch: r.channel.slice(2), run: r.run ?? '—' })}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f16.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f16.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

const CH_COLOR: Record<TcId, string> = { tc1: '#ff6b5a', tc2: '#f0d36e', tc3: '#6ec8f0' };
const TCS: TcId[] = ['tc1', 'tc2', 'tc3'];

/** Trazas del registro (T contra t) con la línea del acople: botones por canal para leer retardo o T final. */
function RunTrace({ run, res }: { run: CondRun; res: number }) {
  const { t } = useTranslation();
  const ctl = () => useF16.getState().stage?.controller;
  const data = TCS.map((c) => ({ c, ...channelF16(run, c, res) })).filter((d) => d.x.length > 1);
  if (!data.length) return <p className="hint">{t('f16.lens.noRun')}</p>;
  let lo = Infinity;
  let hi = -Infinity;
  let T = 1;
  for (const d of data) {
    for (const v of d.x) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    T = Math.max(T, d.t[d.t.length - 1]);
  }
  lo = Math.floor(lo - 1);
  hi = Math.ceil(Math.max(hi, lo + 10) + 1);
  const X = (tt: number) => 30 + (tt / T) * 640;
  const Y = (v: number) => 118 - ((v - lo) / (hi - lo)) * 108;
  const poly = (d: { t: number[]; x: number[] }) => d.x.map((v, i) => `${X(d.t[i]).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  return (
    <div>
      <svg viewBox="0 0 680 128" role="img" aria-label={t('f16.lens.trace', { run: run.id })} className="lens-svg" style={{ background: '#10261a' }}>
        <text x={4} y={14} fontSize={10} fill="#9fb5a6">{hi} °C</text>
        <text x={4} y={120} fontSize={10} fill="#9fb5a6">{lo} °C</text>
        {run.tCouple !== null && <line x1={X(run.tCouple)} x2={X(run.tCouple)} y1={8} y2={120} stroke="#f0d36e" strokeDasharray="4 4" />}
        {data.map((d) => <polyline key={d.c} fill="none" stroke={CH_COLOR[d.c]} strokeWidth={1.4} points={poly(d)} />)}
      </svg>
      <p className="hint">{t('f16.lens.run', { run: run.id, s: run.intervalS, total: fmt(T, 0) })}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
        {data.map((d) => (
          <span key={d.c} style={{ display: 'inline-flex', gap: '0.2rem' }}>
            <button className="btn small" style={{ borderColor: CH_COLOR[d.c] }} onClick={() => ctl()?.readDelay(d.c, run.id)}>{t('f16.lens.delay', { ch: d.c.slice(2) })}</button>
            <button className="btn small" style={{ borderColor: CH_COLOR[d.c] }} onClick={() => ctl()?.readBarTemp(d.c, run.id)}>{t('f16.lens.final', { ch: d.c.slice(2) })}</button>
          </span>
        ))}
      </div>
    </div>
  );
}

function digitalLine(r: ReadingF16): string {
  const d = decimals(r.resolution);
  if (r.kind === 'delay') return `${r.channel ?? ''} Δt ${fmt(r.value, 2)} s`;
  return `${fmt(r.value, d)} ${r.unit}`;
}

function lastRun(w: F16World): CondRun | null {
  const id = w.recording ?? w.runOrder[w.runOrder.length - 1];
  return id === undefined || id === null ? null : (w.runs[id] ?? null);
}

export function LensF16() {
  const { t } = useTranslation();
  const lens = useF16((s) => s.settings.lens) as F16Lens | null;
  const rt = useF16((s) => s.runtime);
  useF16((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF16 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF16.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  const run = lastRun(w);
  const scale = lens === 'ruler' || lens === 'cyl01' || lens === 'thermo01';
  return (
    <aside className="lens-panel f16-lens" role="dialog" aria-label={t('f16.lens.title')}>
      <header>
        <strong>🔍 {t(`f16.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {scale && ok && <ScaleSvg v={last!.value} step={last!.resolution} unit="" />}
      {!scale && last && <Digital lines={[digitalLine(last)]} />}
      {lens === 'logger01' && run && w.recording === null && <RunTrace run={run} res={w.params.tc.resC} />}
      {lens === 'logger01' && w.recording !== null && <p className="hint">{t('f16.lens.recording')}</p>}
      {!last && <p className="hint">{t('f16.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f16.lens.note')}</p>
    </aside>
  );
}
