/**
 * Visor de lectura de F21: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). La brújula y el inclinómetro con su limbo y la aguja en el valor leído (con el
 * corrimiento por paralaje si lo hubo) y las pantallas del teslámetro, el amperímetro, el termopar, la fuente y el
 * contador de vueltas. No corrige nada: una sonda sin cero o invertida muestra su lectura equivocada.
 */
import { useTranslation } from 'react-i18next';
import { useF21 } from './store';
import type { F21Lens } from '../../engine/f21/host';
import type { EyeTargetF21 } from '../../engine/f21/F21Lab3D';
import type { ReadingF21 } from '../../simulation/f21-world/types';

const LENS_INSTRUMENTS: Record<F21Lens, string[]> = {
  compass01: ['compass01'], dip01: ['dip01'], teslameter01: ['probe1', 'probe2'], ammeter01: ['ammeter01'], thermo01: ['thermo01'], supply01: ['ammeter01'], frame01: ['frame01'],
};

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F21Lens {
  switch (sel) {
    case 'compass01':
    case 'dip01':
    case 'ammeter01':
    case 'thermo01':
    case 'supply01':
    case 'frame01':
      return sel;
    case 'spool01':
      return 'frame01';
    case 'reverser01':
      return 'ammeter01';
    default:
      return 'teslameter01';
  }
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF21 {
  return lensFor(sel);
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

/** Limbo ampliado con la aguja en el valor leído: brújula (0° arriba, horario) o inclinómetro (0° horizontal). */
function DialSvg({ v, kind }: { v: number; kind: 'compass' | 'dip' }) {
  const c = 90;
  const R = 80;
  const ticks = [];
  // Solo ±25° alrededor de la lectura, marcas cada grado.
  const base = Math.round(v);
  for (let d = base - 25; d <= base + 25; d++) {
    const a = kind === 'compass' ? ((d - 90) * Math.PI) / 180 : (d * Math.PI) / 180;
    const len = d % 10 === 0 ? 14 : d % 5 === 0 ? 10 : 6;
    ticks.push(<line key={d} x1={c + Math.cos(a) * (R - len)} y1={c + Math.sin(a) * (R - len)} x2={c + Math.cos(a) * R} y2={c + Math.sin(a) * R} stroke="currentColor" strokeWidth={d % 10 === 0 ? 1.6 : 0.8} />);
    if (d % 10 === 0) {
      const lab = kind === 'compass' ? ((d % 360) + 360) % 360 : d;
      ticks.push(<text key={`t${d}`} x={c + Math.cos(a) * (R - 24)} y={c + Math.sin(a) * (R - 24) + 4} fontSize={10} textAnchor="middle" fill="currentColor">{lab}°</text>);
    }
  }
  const a = kind === 'compass' ? ((v - 90) * Math.PI) / 180 : (v * Math.PI) / 180;
  return (
    <svg viewBox="0 0 180 180" role="img" aria-hidden="true" className="lens-svg" style={{ maxWidth: 260 }}>
      <circle cx={c} cy={c} r={R} fill="var(--lens-bg, #f3ecd8)" />
      {ticks}
      <line x1={c} y1={c} x2={c + Math.cos(a) * (R - 4)} y2={c + Math.sin(a) * (R - 4)} stroke="#c0392b" strokeWidth={2.4} />
      <circle cx={c} cy={c} r={4} fill="#b8913a" />
    </svg>
  );
}

function Digital({ lines }: { lines: string[] }) {
  return <div className="lens-digital" style={{ fontFamily: 'monospace', background: '#10261a', color: '#7CFC9A', padding: '0.4rem 0.6rem', borderRadius: 6 }}>{lines.map((l) => <div key={l}>{l}</div>)}</div>;
}

function ReadingLine({ r }: { r: ReadingF21 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.kind === 'field') val += ` · ${t(`f21.lens.probe.${r.instrumentId}`)}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f21.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f21.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

function digitalLine(r: ReadingF21): string {
  const d = decimals(r.resolution);
  switch (r.kind) {
    case 'field':
      return `${r.instrumentId === 'probe2' ? 'S2' : 'S1'}  ${fmt(r.value, d)} µT`;
    case 'current':
      return `I  ${fmt(r.value, d)} A`;
    case 'turns':
      return `N  ${fmt(r.value, 0)}`;
    case 'temperature':
      return `T  ${fmt(r.value, d)} °C`;
    default:
      return `${fmt(r.value, d)} ${r.unit}`;
  }
}

export function LensF21() {
  const { t } = useTranslation();
  const lens = useF21((s) => s.settings.lens) as F21Lens | null;
  const rt = useF21((s) => s.runtime);
  useF21((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF21 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF21.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  const dial = lens === 'compass01' || lens === 'dip01';
  return (
    <aside className="lens-panel f21-lens" role="dialog" aria-label={t('f21.lens.title')}>
      <header>
        <strong>🔍 {t(`f21.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {dial && ok && <DialSvg v={last!.value} kind={lens === 'compass01' ? 'compass' : 'dip'} />}
      {!dial && last && <Digital lines={[digitalLine(last)]} />}
      {!last && <p className="hint">{t('f21.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f21.lens.note')}</p>
    </aside>
  );
}
