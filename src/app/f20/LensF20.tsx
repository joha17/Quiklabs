/**
 * Visor de lectura de F20: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real): la pantalla del multímetro con su modo y rango, la de cada sensor de corriente con su
 * frecuencia de muestreo, y el cuadrante de aguja de la fuente (corrido si se miró de costado). No corrige nada: un
 * sensor sin calibrar muestra su corriente equivocada y un rango chico muestra OL.
 */
import { useTranslation } from 'react-i18next';
import { useF20 } from './store';
import type { F20Lens } from '../../engine/f20/host';
import type { EyeTargetF20 } from '../../engine/f20/F20Lab3D';
import type { ReadingF20 } from '../../simulation/f20-world/types';

const LENS_INSTRUMENTS: Record<F20Lens, string[]> = { meter01: ['meter01'], cs1: ['cs1'], cs2: ['cs2'], supply01: ['supply01'] };

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F20Lens {
  if (sel === 'cs1' || sel === 'cs2' || sel === 'supply01') return sel;
  return 'meter01';
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF20 {
  return lensFor(sel);
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

function Digital({ lines }: { lines: string[] }) {
  return <div className="lens-digital" style={{ fontFamily: 'monospace', background: '#10261a', color: '#7CFC9A', padding: '0.4rem 0.6rem', borderRadius: 6, fontSize: '1.4rem' }}>{lines.map((l) => <div key={l}>{l}</div>)}</div>;
}

/** Cuadrante de aguja con el valor registrado (la aguja dibujada es la lectura, con su paralaje si lo hubo). */
function NeedleSvg({ v, full, unit }: { v: number; full: number; unit: string }) {
  const ticks = [];
  const R = 110;
  const cx = 170;
  const cy = 140;
  const ang = (f: number) => Math.PI * (1.2 + 0.6 * f);
  for (let i = 0; i <= 30; i++) {
    const a = ang(i / 30);
    const L = i % 5 === 0 ? 16 : 8;
    ticks.push(<line key={i} x1={cx + Math.cos(a) * R} y1={cy + Math.sin(a) * R} x2={cx + Math.cos(a) * (R - L)} y2={cy + Math.sin(a) * (R - L)} stroke="currentColor" strokeWidth={1} />);
    if (i % 10 === 0) ticks.push(<text key={`t${i}`} x={cx + Math.cos(a) * (R - 28)} y={cy + Math.sin(a) * (R - 28)} fontSize={12} textAnchor="middle" fill="currentColor">{fmt((full * i) / 30, full < 2 ? 1 : 0)}</text>);
  }
  const a = ang(Math.max(0, Math.min(1, v / full)));
  return (
    <svg viewBox="0 0 340 150" role="img" aria-hidden="true" className="lens-svg">
      <rect x={0} y={0} width={340} height={150} fill="var(--lens-bg, #f3ecd8)" />
      {ticks}
      <text x={cx} y={cy - 40} fontSize={18} textAnchor="middle" fill="currentColor">{unit}</text>
      <line x1={cx} y1={cy} x2={cx + Math.cos(a) * (R - 4)} y2={cy + Math.sin(a) * (R - 4)} stroke="#c0392b" strokeWidth={2.5} />
    </svg>
  );
}

function ReadingLine({ r }: { r: ReadingF20 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  const val = Number.isFinite(r.value) ? `${fmt(r.value, d)} ${r.unit}` : 'OL';
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f20.lens.res', { res: fmt(r.resolution, d), unit: r.unit })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f20.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

export function LensF20() {
  const { t } = useTranslation();
  const lens = useF20((s) => s.settings.lens) as F20Lens | null;
  const rt = useF20((s) => s.runtime);
  useF20((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF20 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF20.getState().setSettings({ lens: null });
  const P = w.params;
  return (
    <aside className="lens-panel f20-lens" role="dialog" aria-label={t('f20.lens.title')}>
      <header>
        <strong>🔍 {t(`f20.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {last && lens === 'supply01' && <NeedleSvg v={last.value} full={last.unit === 'V' ? P.supply.meterVFull : P.supply.meterAFull} unit={last.unit} />}
      {last && lens !== 'supply01' && <Digital lines={[Number.isFinite(last.value) ? `${fmt(last.value, decimals(last.resolution))} ${last.unit}` : 'OL']} />}
      {!last && <p className="hint">{t('f20.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f20.lens.note')}</p>
    </aside>
  );
}
