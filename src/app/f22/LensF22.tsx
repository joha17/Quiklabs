/**
 * Visor de lectura de F22: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real): la regla bajo la placa (con paralaje si lo hubo) y las pantallas de la fuente, el
 * amperímetro, la balanza, el teslámetro, el sensor de fuerza y torque y el goniómetro. No corrige nada: una sonda dada
 * vuelta muestra el campo con el signo cambiado y una balanza sin tarar muestra su corrimiento.
 */
import { useTranslation } from 'react-i18next';
import { useF22 } from './store';
import type { F22Lens } from '../../engine/f22/host';
import type { EyeTargetF22 } from '../../engine/f22/F22Lab3D';
import type { ReadingF22 } from '../../simulation/f22-world/types';
import { sourceDisplayF22 } from '../../simulation/f22-world/world';

const LENS_INSTRUMENTS: Record<F22Lens, string[]> = {
  source01: ['ammeter01'], ammeter01: ['ammeter01'], balance01: ['balance01'], tesla01: ['tesla01'], fsensor01: ['fsensor01'], stage01: ['stage01'], ruler: ['ruler01'],
};

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F22Lens {
  switch (sel) {
    case 'source01':
      return 'source01';
    case 'balance01':
    case 'magnets01':
    case 'stand01':
    case 'plate01':
      return 'balance01';
    case 'tesla01':
    case 'probe01':
    case 'fieldctl01':
    case 'em01':
      return 'tesla01';
    case 'fsensor01':
    case 'rod01':
    case 'loop01':
      return 'fsensor01';
    case 'stage01':
      return 'stage01';
    case 'ruler01':
    case 'rack01':
      return 'ruler';
    default:
      return 'ammeter01';
  }
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF22 {
  switch (sel) {
    case 'ruler01':
    case 'plate01':
    case 'rack01':
      return 'ruler:plate';
    case 'source01':
      return 'source01';
    case 'balance01':
    case 'magnets01':
    case 'stand01':
      return 'balance01';
    case 'tesla01':
    case 'probe01':
      return 'tesla01';
    case 'fieldctl01':
    case 'em01':
      return 'fieldctl01';
    case 'fsensor01':
    case 'rod01':
    case 'loop01':
      return 'fsensor01';
    case 'stage01':
      return 'stage01';
    default:
      return 'ammeter01';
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

function ReadingLine({ r }: { r: ReadingF22 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f22.lens.target.${r.target}`, { defaultValue: r.target })}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f22.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f22.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

function digitalLine(r: ReadingF22): string {
  const d = decimals(r.resolution);
  switch (r.kind) {
    case 'field':
      return `B ${fmt(r.value, d)} T`;
    case 'force':
      return `F ${fmt(r.value, d)} N`;
    case 'torque':
      return `τ ${fmt(r.value, d)} N·m`;
    case 'angle':
      return `θ ${fmt(r.value, d)}°`;
    case 'current':
      return `I ${fmt(r.value, d)} A`;
    default:
      return `${fmt(r.value, d)} ${r.unit}`;
  }
}

export function LensF22() {
  const { t } = useTranslation();
  const lens = useF22((s) => s.settings.lens) as F22Lens | null;
  const rt = useF22((s) => s.runtime);
  useF22((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF22 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF22.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  const src = sourceDisplayF22(w);
  return (
    <aside className="lens-panel f22-lens" role="dialog" aria-label={t('f22.lens.title')}>
      <header>
        <strong>🔍 {t(`f22.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {lens === 'source01' && <Digital lines={[`${fmt(src.v, 2)} V · ${fmt(src.a, 2)} A · ${src.cv ? 'CV' : 'CC'}`, `SET ${fmt(w.source.iSet, 2)} A`]} />}
      {lens === 'ruler' && ok && <ScaleSvg v={last!.value} unit="" />}
      {lens !== 'ruler' && last && <Digital lines={[digitalLine(last)]} />}
      {!last && <p className="hint">{t('f22.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f22.lens.note')}</p>
    </aside>
  );
}
