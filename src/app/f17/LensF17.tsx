/**
 * Visor de lectura de F17: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). La regla del banco (con paralaje si lo hubo) y las pantallas del generador, del sensor
 * de fuerza, de la sonda de campo, del electrómetro, de la fuente y del multímetro. No corrige nada: un sensor sin
 * calibrar muestra su fuerza equivocada y un electrómetro sin tierra muestra su potencial flotante.
 */
import { useTranslation } from 'react-i18next';
import { useF17 } from './store';
import type { F17Lens } from '../../engine/f17/host';
import type { EyeTargetF17 } from '../../engine/f17/F17Lab3D';
import type { ReadingF17 } from '../../simulation/f17-world/types';

const LENS_INSTRUMENTS: Record<F17Lens, string[]> = {
  ruler: ['ruler01'], gen01: ['gen01'], force01: ['force01'], probemeter01: ['probemeter01'], electrometer01: ['electrometer01'], source01: ['source01'], meter01: ['meter01'],
};

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F17Lens {
  switch (sel) {
    case 'ruler01':
    case 'sphereB':
      return 'ruler';
    case 'gen01':
    case 'wand01':
      return 'gen01';
    case 'probe01':
    case 'probemeter01':
      return 'probemeter01';
    case 'electrometer01':
    case 'vprobe01':
      return 'electrometer01';
    case 'source01':
      return 'source01';
    case 'meter01':
    case 'tip01':
      return 'meter01';
    default:
      return 'force01';
  }
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF17 {
  const l = lensFor(sel);
  return l === 'ruler' ? 'ruler' : l;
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

function ReadingLine({ r }: { r: ReadingF17 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f17.lens.target.${r.target}`, { defaultValue: r.target })}`;
  if (r.px !== undefined && r.px !== null && r.py !== undefined && r.py !== null) val += ` · (${fmt(r.px, 1)}; ${fmt(r.py, 1)}) cm`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f17.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f17.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

function digitalLine(r: ReadingF17): string {
  const d = decimals(r.resolution);
  switch (r.kind) {
    case 'force':
      return `F ${fmt(r.value, d)} mN`;
    case 'probeForce':
      return `F${r.target ?? ''} ${fmt(r.value, d)} mN`;
    case 'charge':
      return `q ${fmt(r.value, d)} nC`;
    default:
      return `${fmt(r.value, d)} ${r.unit}`;
  }
}

export function LensF17() {
  const { t } = useTranslation();
  const lens = useF17((s) => s.settings.lens) as F17Lens | null;
  const rt = useF17((s) => s.runtime);
  useF17((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF17 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF17.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  return (
    <aside className="lens-panel f17-lens" role="dialog" aria-label={t('f17.lens.title')}>
      <header>
        <strong>🔍 {t(`f17.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {lens === 'ruler' && ok && <ScaleSvg v={last!.value} unit="" />}
      {lens !== 'ruler' && last && <Digital lines={[digitalLine(last)]} />}
      {!last && <p className="hint">{t('f17.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f17.lens.note')}</p>
    </aside>
  );
}
