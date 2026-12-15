/**
 * Visor de lectura de F30: amplía lo que se acaba de leer con la lectura registrada (la que produjo el dominio con la
 * técnica real). La cinta y el tambor del micrómetro como escalas, el rótulo de la diapositiva y del láser, la tarjeta
 * con la mancha, y la pantalla del fotómetro con el perfil del último barrido: el estudiante elige qué mínimo o máximo
 * leer. No corrige nada: un barrido saturado muestra el techo plano y un cero mal hecho muestra el fondo corrido.
 */
import { useTranslation } from 'react-i18next';
import { useF30 } from './store';
import type { F30Lens } from '../../engine/f30/host';
import type { EyeTargetF30 } from '../../engine/f30/F30Lab3D';
import type { F30World, ReadingF30, ScanRun } from '../../simulation/f30-world/types';
import { featuresF30 } from '../../simulation/f30-world/world';

const LENS_INSTRUMENTS: Record<F30Lens, string[]> = {
  meter01: ['meter01'], card: ['screen01'], micrometer: ['single01'], slide: ['double01'], tape: ['tape01'], laser01: ['laser01'],
};

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F30Lens {
  switch (sel) {
    case 'screen01':
      return 'card';
    case 'single01':
      return 'micrometer';
    case 'double01':
      return 'slide';
    case 'tape01':
      return 'tape';
    case 'laser01':
      return 'laser01';
    default:
      return 'meter01';
  }
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF30 {
  switch (sel) {
    case 'screen01':
    case 'det01':
      return 'card';
    case 'single01':
    case 'holder01':
      return 'micrometer';
    case 'double01':
      return 'slide';
    case 'tape01':
    case 'rail01':
      return 'tape';
    case 'laser01':
      return 'laser01';
    default:
      return 'meter01';
  }
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

/** Escala alrededor del valor leído (marcas finas, números cada unidad mayor); el índice rojo marca lo leído. */
function ScaleSvg({ v, unit, major }: { v: number; unit: string; major: number }) {
  const px = 90 / major;
  const ticks = [];
  const c0 = Math.floor(v / major) - 3;
  for (let i = c0 * 10; i <= (c0 + 7) * 10; i++) {
    const x = 20 + (i / 10 - c0) * major * px;
    const len = i % 10 === 0 ? 26 : i % 5 === 0 ? 18 : 11;
    ticks.push(<line key={i} x1={x} x2={x} y1={10} y2={10 + len} stroke="currentColor" strokeWidth={i % 10 === 0 ? 1.4 : 0.8} />);
    if (i % 10 === 0) ticks.push(<text key={`t${i}`} x={x} y={52} fontSize={11} textAnchor="middle" fill="currentColor">{fmt((i / 10) * major, major < 1 ? 2 : 0)}{unit}</text>);
  }
  const xi = 20 + (v / major - c0) * major * px;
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

function ReadingLine({ r }: { r: ReadingF30 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.kind === 'feature' && r.index !== undefined) val += ` · ${t(r.channel === 'min' ? 'f30.lens.minN' : 'f30.lens.maxN', { n: r.index, run: r.run })}`;
  else if (r.target) val += ` · ${t(`f30.lens.target.${r.target}`, { defaultValue: r.target })}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f30.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f30.flag.${f}`, { defaultValue: f })).join(', ')}</span>}
    </p>
  );
}

/** Perfil del barrido con sus rasgos numerados: un clic en un mínimo o máximo registra la lectura de su posición. */
function ScanProfile({ run }: { run: ScanRun }) {
  const { t } = useTranslation();
  const ctl = () => useF30.getState().stage?.controller;
  const n = Math.min(run.y.length, run.v.length);
  if (n < 2) return <p className="hint">{t('f30.lens.noRun')}</p>;
  const y0 = -run.rangeMm;
  const y1 = run.rangeMm;
  let hi = 1e-9;
  for (let i = 0; i < n; i++) if (Number.isFinite(run.v[i])) hi = Math.max(hi, run.v[i]);
  const X = (y: number) => 8 + ((y - y0) / (y1 - y0)) * 664;
  const Y = (v: number) => 120 - (Math.max(0, v) / hi) * 108;
  const stride = Math.max(1, Math.floor(n / 1400));
  const pts: string[] = [];
  for (let i = 0; i < n; i += stride) if (Number.isFinite(run.v[i])) pts.push(`${X(run.y[i]).toFixed(1)},${Y(run.v[i]).toFixed(1)}`);
  const feats = run.next >= run.total ? featuresF30(run).filter((f) => Math.abs(f.order) <= 6) : [];
  const label = (f: { kind: string; order: number }) => `${f.kind === 'min' ? 'm' : 'M'}${f.order > 0 ? '+' : ''}${f.order}`;
  return (
    <div>
      <svg viewBox="0 0 680 132" role="img" aria-label={t('f30.lens.trace', { run: run.id })} className="lens-svg" style={{ background: '#10261a' }}>
        <line x1={8} x2={672} y1={120} y2={120} stroke="#24402e" />
        <line x1={X(0)} x2={X(0)} y1={8} y2={120} stroke="#24402e" strokeDasharray="3 3" />
        <polyline fill="none" stroke="#7CFC9A" strokeWidth={1.2} points={pts.join(' ')} />
        {feats.map((f) => (
          <g key={`${f.kind}${f.order}`} style={{ cursor: 'pointer' }} onClick={() => ctl()?.readFeature(f.kind, f.order, run.id)}>
            <circle cx={X(f.y)} cy={Y(f.v)} r={4} fill={f.kind === 'min' ? '#6ec8f0' : '#f0d36e'} stroke="#10261a" />
            <text x={X(f.y)} y={f.kind === 'min' ? Y(f.v) - 6 : Math.max(10, Y(f.v) - 7)} fontSize={10} fill={f.kind === 'min' ? '#6ec8f0' : '#f0d36e'} textAnchor="middle">{label(f)}</text>
          </g>
        ))}
      </svg>
      <p className="hint">{t('f30.lens.run', { run: run.id, step: fmt(run.stepMm, 2), range: fmt(run.rangeMm, 0), pts: run.next, total: run.total })}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
        {feats.map((f) => <button key={`${f.kind}${f.order}`} className="btn small" onClick={() => ctl()?.readFeature(f.kind, f.order, run.id)}>{t(f.kind === 'min' ? 'f30.lens.min' : 'f30.lens.max')} {f.order}</button>)}
      </div>
    </div>
  );
}

function digitalLine(r: ReadingF30, t: (k: string, o?: Record<string, unknown>) => string): string {
  const d = decimals(r.resolution);
  switch (r.kind) {
    case 'intensity':
      return `${fmt(r.value, d)} mV · y ${fmt(r.aux, 2)} mm`;
    case 'feature':
      return `${r.channel === 'min' ? t('f30.lens.min') : t('f30.lens.max')} ${r.index ?? ''} · y ${fmt(r.value, 2)} mm`;
    case 'wavelength':
      return `λ ${fmt(r.value, 0)} nm`;
    case 'label':
      return `d ${fmt(r.value, 2)} mm · a ${fmt(r.aux, 2)} mm`;
    case 'spot':
      return `y ${fmt(r.value, d)} mm`;
    default:
      return `${fmt(r.value, d)} ${r.unit}`;
  }
}

function lastRun(w: F30World): ScanRun | null {
  const id = w.scanning ?? w.runOrder[w.runOrder.length - 1];
  return id === undefined || id === null ? null : (w.runs[id] ?? null);
}

export function LensF30() {
  const { t } = useTranslation();
  const lens = useF30((s) => s.settings.lens) as F30Lens | null;
  const rt = useF30((s) => s.runtime);
  useF30((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF30 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF30.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  const run = lastRun(w);
  const scale = lens === 'tape' || lens === 'micrometer';
  return (
    <aside className="lens-panel f30-lens" role="dialog" aria-label={t('f30.lens.title')}>
      <header>
        <strong>🔍 {t(`f30.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {scale && ok && <ScaleSvg v={last!.value} unit={lens === 'tape' ? '' : ''} major={lens === 'tape' ? 1 : 0.05} />}
      {!scale && last && <Digital lines={[digitalLine(last, t)]} />}
      {lens === 'meter01' && run && <ScanProfile run={run} />}
      {lens === 'meter01' && w.scanning !== null && <p className="hint">{t('f30.lens.scanning')}</p>}
      {!last && <p className="hint">{t('f30.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f30.lens.note')}</p>
    </aside>
  );
}
