/**
 * Visor de lectura de F28: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). La regla del riel (con paralaje si lo hubo), el aro graduado del analizador, las
 * pantallas del lector (ángulo, cuentas y el barrido registrado), del luxómetro y de la fuente, y la etiqueta de
 * procedencia del simulador solar. No corrige nada: un cero hecho con luz o una red girada se ven tal cual.
 */
import { useTranslation } from 'react-i18next';
import { useF28 } from './store';
import type { F28Lens } from '../../engine/f28/host';
import type { EyeTargetF28 } from '../../engine/f28/F28Lab3D';
import type { F28World, ReadingF28 } from '../../simulation/f28-world/types';

const LENS_INSTRUMENTS: Record<F28Lens, string[]> = {
  readout01: ['readout01'], lux01: ['lux01'], supply01: [], ruler: ['rail01'], ring: ['pol1', 'pol2'], solar01: [],
};

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F28Lens {
  switch (sel) {
    case 'lux01':
    case 'luxhead01':
    case 'cap01':
      return 'lux01';
    case 'supply01':
    case 'bulb01':
    case 'panel01':
      return 'supply01';
    case 'rail01':
      return 'ruler';
    case 'pol1':
    case 'pol2':
      return 'ring';
    case 'solar01':
    case 'fiber01':
      return 'solar01';
    default:
      return 'readout01';
  }
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF28 {
  switch (sel) {
    case 'lux01':
    case 'cap01':
      return 'lux01';
    case 'supply01':
    case 'bulb01':
    case 'panel01':
      return 'supply01';
    case 'rail01':
    case 'luxhead01':
      return 'ruler:sensor';
    case 'pol1':
    case 'pol2':
      return 'ring:pol2';
    case 'solar01':
    case 'fiber01':
      return 'solar01';
    default:
      return 'readout01';
  }
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

/** Escala alrededor del valor leído (marcas cada milímetro, números cada centímetro); el índice rojo marca lo leído. */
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

function ReadingLine({ r }: { r: ReadingF28 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f28.lens.target.${r.target}`, { defaultValue: r.target })}`;
  if (r.kind === 'angle' && typeof r.aux === 'number') val += ` · ${t('f28.lens.counts', { n: r.aux })}`;
  if (r.kind === 'light' && typeof r.aux === 'number' && r.unit === 'lx') val += ` · ${t('f28.lens.range', { r: r.aux })}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f28.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f28.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

/** Barrido del detector registrado al mover el brazo: cuentas contra el ángulo mostrado. */
function ScanSvg({ w }: { w: F28World }) {
  const { t } = useTranslation();
  const s = [...w.spectro.scan].sort((p, q) => p[0] - q[0]);
  if (s.length < 2) return <p className="hint">{t('f28.lens.noScan')}</p>;
  const lo = s[0][0];
  const hi = s[s.length - 1][0];
  const span = Math.max(0.05, hi - lo);
  let cmax = 1;
  for (const [, n] of s) cmax = Math.max(cmax, n);
  const pts = s.map(([a, n]) => `${(8 + ((a - lo) / span) * 664).toFixed(1)},${(120 - (n / cmax) * 110).toFixed(1)}`).join(' ');
  return (
    <div>
      <svg viewBox="0 0 680 128" role="img" aria-label={t('f28.lens.scan')} className="lens-svg" style={{ background: '#10261a' }}>
        <polyline fill="none" stroke="#6ec8f0" strokeWidth={1.4} points={pts} />
      </svg>
      <p className="hint">{t('f28.lens.scanRange', { lo: fmt(lo, 2), hi: fmt(hi, 2), max: cmax })}</p>
    </div>
  );
}

/** Aro graduado del analizador alrededor del valor leído. */
function RingSvg({ v }: { v: number }) {
  const ticks = [];
  for (let d = -20; d <= 20; d++) {
    const a = Math.round(v) + d;
    const x = 340 + d * 16;
    const major = a % 10 === 0;
    ticks.push(<line key={d} x1={x} x2={x} y1={10} y2={major ? 34 : a % 5 === 0 ? 26 : 18} stroke="currentColor" strokeWidth={major ? 1.4 : 0.8} />);
    if (major) ticks.push(<text key={`t${d}`} x={x} y={52} fontSize={11} textAnchor="middle" fill="currentColor">{((a % 360) + 360) % 360}°</text>);
  }
  const xi = 340 + (v - Math.round(v)) * 16;
  return (
    <svg viewBox="0 0 680 64" role="img" aria-hidden="true" className="lens-svg">
      <rect x={0} y={8} width={680} height={32} fill="var(--lens-bg, #f3ecd8)" />
      {ticks}
      <polygon points={`${xi},40 ${xi - 6},60 ${xi + 6},60`} fill="#c0392b" />
    </svg>
  );
}

function digitalLine(r: ReadingF28): string {
  const d = decimals(r.resolution);
  if (r.kind === 'angle') return `θ ${fmt(r.value, d)}° · ${typeof r.aux === 'number' ? r.aux : '—'} cuentas`;
  return `${fmt(r.value, d)} ${r.unit}`;
}

export function LensF28() {
  const { t } = useTranslation();
  const lens = useF28((s) => s.settings.lens) as F28Lens | null;
  const rt = useF28((s) => s.runtime);
  useF28((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF28 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF28.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  const sup = w.rail;
  return (
    <aside className="lens-panel f28-lens" role="dialog" aria-label={t('f28.lens.title')}>
      <header>
        <strong>🔍 {t(`f28.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {lens === 'ruler' && ok && <ScaleSvg v={last!.value} unit="" />}
      {lens === 'ring' && ok && <RingSvg v={last!.value} />}
      {(lens === 'readout01' || lens === 'lux01') && last && <Digital lines={[digitalLine(last)]} />}
      {lens === 'readout01' && <ScanSvg w={w} />}
      {lens === 'supply01' && <Digital lines={[sup.supplyOn ? `${fmt(sup.volts, 1)} V` : '-,- V', t(`f28.word.${sup.source}`)]} />}
      {lens === 'solar01' && (
        <div className="lens-digital" style={{ background: '#f6f1dc', color: '#13212e', padding: '0.4rem 0.6rem', borderRadius: 6 }}>
          <strong>QL-SOL-SINT v1.0</strong>
          <div>{t('f28.lens.solarModel')}</div>
          <div>{t('f28.lens.solarProfile', { p: t(`f28.word.${w.solar.profile}`) })}</div>
          <div>{t('f28.lens.solarStatus')}</div>
        </div>
      )}
      {inst.length > 0 && !last && <p className="hint">{t('f28.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f28.lens.note')}</p>
    </aside>
  );
}
