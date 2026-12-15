/**
 * Visor de lectura de F29: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). El transportador alrededor del ángulo leído (con paralaje si lo hubo), la pantalla del
 * lector del fotómetro, la regla del banco bajo el índice del carro y la escala en mm de la media pantalla con la
 * imagen. No corrige nada: un ángulo medido desde la superficie aparece como se leyó y una imagen borrosa se ve borrosa.
 */
import { useTranslation } from 'react-i18next';
import { useF29 } from './store';
import type { F29Lens } from '../../engine/f29/host';
import type { EyeTargetF29 } from '../../engine/f29/F29Lab3D';
import type { ReadingF29 } from '../../simulation/f29-world/types';

const LENS_INSTRUMENTS: Record<F29Lens, string[]> = {
  disc: ['platform01'], meter01: ['detector01'], rail: ['bench01'], screen01: ['screen01'],
};

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F29Lens {
  switch (sel) {
    case 'detector01':
    case 'meter01':
      return 'meter01';
    case 'bench01':
    case 'holder01':
    case 'objlamp01':
      return 'rail';
    case 'screen01':
      return 'screen01';
    default:
      return 'disc';
  }
}

/** Vista de lectura (de frente o desde arriba, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF29 {
  switch (sel) {
    case 'detector01':
    case 'meter01':
      return 'meter01';
    case 'holder01':
    case 'concave01':
    case 'convex01':
      return 'rail:mirror';
    case 'objlamp01':
      return 'rail:object';
    case 'bench01':
      return 'rail:screen';
    case 'screen01':
      return 'screen01';
    default:
      return 'disc';
  }
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

/** Regla alrededor del valor leído (marcas cada milímetro, números cada centímetro); el índice rojo marca lo leído. */
function ScaleSvg({ v }: { v: number }) {
  const px = 9;
  const ticks = [];
  const c0 = Math.floor(v) - 3;
  for (let i = c0 * 10; i <= (c0 + 7) * 10; i++) {
    const x = 20 + (i / 10 - c0) * px * 10;
    const len = i % 10 === 0 ? 26 : i % 5 === 0 ? 18 : 11;
    ticks.push(<line key={i} x1={x} x2={x} y1={10} y2={10 + len} stroke="currentColor" strokeWidth={i % 10 === 0 ? 1.4 : 0.8} />);
    if (i % 10 === 0) ticks.push(<text key={`t${i}`} x={x} y={52} fontSize={11} textAnchor="middle" fill="currentColor">{i / 10}</text>);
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

/** Trozo del transportador (±12° alrededor de lo leído) con la marca del haz en rojo. */
function ProtractorSvg({ v }: { v: number }) {
  const cx = 340;
  const cy = 420;
  const R = 380;
  const ticks = [];
  const a0 = Math.floor(v) - 12;
  for (let i = a0 * 2; i <= (a0 + 24) * 2; i++) {
    const deg = i / 2;
    const a = ((deg - v) * Math.PI) / 180 - Math.PI / 2;
    const len = deg % 10 === 0 ? 30 : deg % 5 === 0 ? 22 : Number.isInteger(deg) ? 15 : 8;
    const x1 = cx + R * Math.cos(a);
    const y1 = cy + R * Math.sin(a);
    const x2 = cx + (R - len) * Math.cos(a);
    const y2 = cy + (R - len) * Math.sin(a);
    ticks.push(<line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={deg % 10 === 0 ? 1.6 : 0.8} />);
    if (deg % 5 === 0 && deg >= 0 && deg <= 90) {
      ticks.push(<text key={`t${i}`} x={cx + (R - 46) * Math.cos(a)} y={cy + (R - 46) * Math.sin(a) + 4} fontSize={12} textAnchor="middle" fill="currentColor">{deg}°</text>);
    }
  }
  return (
    <svg viewBox="0 0 680 110" role="img" aria-hidden="true" className="lens-svg">
      <rect x={0} y={0} width={680} height={110} fill="var(--lens-bg, #f7f5ee)" />
      {ticks}
      <line x1={cx} y1={4} x2={cx} y2={108} stroke="#c0392b" strokeWidth={3} strokeOpacity={0.85} />
    </svg>
  );
}

/** Escala de la media pantalla (mm bajo el eje) con la punta de la imagen. */
function ScreenSvg({ mm, blur }: { mm: number; blur: number }) {
  const px = 5;
  const ticks = [];
  for (let i = 0; i <= 60; i++) {
    const y = 10 + i * px;
    const len = i % 10 === 0 ? 26 : i % 5 === 0 ? 18 : 10;
    ticks.push(<line key={i} x1={20} x2={20 + len} y1={y} y2={y} stroke="currentColor" strokeWidth={i % 10 === 0 ? 1.4 : 0.8} />);
    if (i % 10 === 0) ticks.push(<text key={`t${i}`} x={52} y={y + 4} fontSize={11} fill="currentColor">{i}</text>);
  }
  const depth = Math.abs(mm);
  const yTip = 10 + depth * px;
  const bpx = Math.max(1, Math.min(30, blur * px));
  return (
    <svg viewBox="0 0 680 320" role="img" aria-hidden="true" className="lens-svg" style={{ maxHeight: 220 }}>
      <defs>
        <filter id="f29blur"><feGaussianBlur stdDeviation={bpx / 2} /></filter>
      </defs>
      <rect x={0} y={0} width={680} height={320} fill="#f4f2ec" />
      {ticks}
      <line x1={0} x2={680} y1={10} y2={10} stroke="#2f6fb0" strokeDasharray="6 4" />
      {Number.isFinite(mm) && (
        <g filter="url(#f29blur)" stroke="#e08a00" fill="#e08a00">
          <line x1={340} x2={340} y1={10} y2={yTip} strokeWidth={6} />
          <polygon points={`340,${yTip + 6} 330,${yTip - 12} 350,${yTip - 12}`} />
        </g>
      )}
      {Number.isFinite(mm) && <line x1={90} x2={620} y1={yTip} y2={yTip} stroke="#c0392b" strokeDasharray="3 3" />}
    </svg>
  );
}

function Digital({ lines }: { lines: string[] }) {
  return <div className="lens-digital" style={{ fontFamily: 'monospace', background: '#13212e', color: '#dfe8c8', padding: '0.4rem 0.6rem', borderRadius: 6 }}>{lines.map((l) => <div key={l}>{l}</div>)}</div>;
}

function ReadingLine({ r }: { r: ReadingF29 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f29.lens.target.${r.target}`, { defaultValue: r.target })}`;
  if (r.kind === 'angle' && r.ref === 'surface') val += ` · ${t('f29.lens.fromSurface')}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f29.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f29.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

export function LensF29() {
  const { t } = useTranslation();
  const lens = useF29((s) => s.settings.lens) as F29Lens | null;
  const rt = useF29((s) => s.runtime);
  useF29((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF29 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF29.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  return (
    <aside className="lens-panel f29-lens" role="dialog" aria-label={t('f29.lens.title')}>
      <header>
        <strong>🔍 {t(`f29.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {lens === 'disc' && ok && <ProtractorSvg v={last!.value} />}
      {lens === 'rail' && ok && <ScaleSvg v={last!.value} />}
      {lens === 'screen01' && last && <ScreenSvg mm={last.value} blur={typeof last.aux === 'number' ? last.aux : 0} />}
      {lens === 'meter01' && last && <Digital lines={[`${fmt(last.value, decimals(last.resolution))} µW`, t(`f29.desc.range_${last.setup?.range ?? 'high'}`)]} />}
      {last && !ok && <p className="pending">{t('f29.lens.noValue')}</p>}
      {!last && <p className="hint">{t('f29.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f29.lens.note')}</p>
    </aside>
  );
}
