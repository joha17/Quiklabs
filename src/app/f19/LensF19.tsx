/**
 * Visor de lectura de F19: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real): la pantalla del multímetro con su rango y anunciadores, la aguja de la fuente sobre su
 * escala (con paralaje si lo hubo) o la pantalla del termopar. No corrige nada: un multímetro sin calibrar muestra su
 * valor con el error de escala y una lectura tomada antes de que la pantalla se estabilice muestra el transitorio.
 */
import { useTranslation } from 'react-i18next';
import { useF19 } from './store';
import type { F19Lens } from '../../engine/f19/host';
import type { EyeTargetF19 } from '../../engine/f19/F19Lab3D';
import type { ReadingF19 } from '../../simulation/f19-world/types';

const LENS_INSTRUMENTS: Record<F19Lens, string[]> = { mm1: ['mm1'], mm2: ['mm2'], ps01: ['ps01'], thermo01: ['thermo01'] };

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F19Lens {
  switch (sel) {
    case 'mm2':
      return 'mm2';
    case 'ps01':
    case 'leads':
      return 'ps01';
    case 'thermo01':
      return 'thermo01';
    default:
      return 'mm1';
  }
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF19 {
  switch (sel) {
    case 'needleV':
    case 'ps01':
    case 'leads':
      return 'needleV';
    case 'needleA':
      return 'needleA';
    case 'mm2':
      return 'mm2';
    case 'thermo01':
      return 'thermo01';
    case 'mm1':
      return 'mm1';
    default:
      return 'board01';
  }
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

/** Escala de la aguja alrededor del valor leído; el índice rojo marca lo leído. */
function NeedleSvg({ v, fs, unit }: { v: number; fs: number; unit: string }) {
  const ticks = [];
  const step = fs >= 10 ? 0.5 : 0.02;
  const n = Math.round(fs / step);
  for (let i = 0; i <= n; i++) {
    const x = 20 + (i / n) * 640;
    const major = i % 10 === 0;
    ticks.push(<line key={i} x1={x} x2={x} y1={10} y2={major ? 36 : i % 5 === 0 ? 28 : 20} stroke="currentColor" strokeWidth={major ? 1.4 : 0.8} />);
    if (major) ticks.push(<text key={`t${i}`} x={x} y={52} fontSize={11} textAnchor="middle" fill="currentColor">{fmt(i * step, fs >= 10 ? 0 : 1)}</text>);
  }
  const xi = 20 + Math.max(0, Math.min(1.02, v / fs)) * 640;
  return (
    <svg viewBox="0 0 680 64" role="img" aria-hidden="true" className="lens-svg">
      <rect x={0} y={8} width={680} height={32} fill="var(--lens-bg, #f3ecd8)" />
      {ticks}
      <polygon points={`${xi},40 ${xi - 6},60 ${xi + 6},60`} fill="#c0392b" />
      <text x={672} y={24} fontSize={12} textAnchor="end" fill="currentColor">{unit}</text>
    </svg>
  );
}

function Digital({ lines }: { lines: string[] }) {
  return <div className="lens-digital" style={{ fontFamily: 'monospace', background: '#b7c4a5', color: '#1b2216', padding: '0.4rem 0.6rem', borderRadius: 6, fontSize: '1.4rem' }}>{lines.map((l) => <div key={l}>{l}</div>)}</div>;
}

function ReadingLine({ r }: { r: ReadingF19 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f19.lens.target.${r.target}`, { defaultValue: t(`f19.obj.${r.target}`, { defaultValue: r.target }) })}`;
  if (r.dial) val += ` · ${t(`f19.dial.${r.dial}`)}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f19.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f19.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

export function LensF19() {
  const { t } = useTranslation();
  const lens = useF19((s) => s.settings.lens) as F19Lens | null;
  const rt = useF19((s) => s.runtime);
  useF19((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF19 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF19.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  const P = w.params.supply;
  return (
    <aside className="lens-panel f19-lens" role="dialog" aria-label={t('f19.lens.title')}>
      <header>
        <strong>🔍 {t(`f19.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {lens === 'ps01' && ok && <NeedleSvg v={last!.value} fs={last!.unit === 'V' ? P.needleV : P.needleA} unit={last!.unit} />}
      {lens !== 'ps01' && last && <Digital lines={[ok ? `${fmt(last.value, decimals(last.resolution))} ${last.unit}` : ' OL ']} />}
      {!last && <p className="hint">{t('f19.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f19.lens.note')}</p>
    </aside>
  );
}
