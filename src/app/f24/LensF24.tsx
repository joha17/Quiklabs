/**
 * Visor de lectura de F24: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real): la pantalla del voltímetro con su modo y rango, la del tacómetro, la del torquímetro y
 * la del analizador con las cuatro trazas de la captura leída (v, i, τ y ω). No corrige nada: una pinza invertida
 * muestra la corriente al revés y un rango chico muestra la onda recortada.
 */
import { useTranslation } from 'react-i18next';
import { useF24 } from './store';
import type { F24Lens } from '../../engine/f24/host';
import type { EyeTargetF24 } from '../../engine/f24/F24Lab3D';
import type { ReadingF24, ScopeRun } from '../../simulation/f24-world/types';
import { channelF24 } from '../../simulation/f24-world/world';

const LENS_INSTRUMENTS: Record<F24Lens, string[]> = { vm01: ['vm01'], tacho01: ['tacho01'], torque01: ['scope01'], scope01: ['scope01'] };

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F24Lens {
  if (sel === 'tacho01' || sel === 'torque01' || sel === 'scope01') return sel;
  if (sel === 'probe01') return 'scope01';
  return 'vm01';
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF24 {
  return lensFor(sel);
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.min(6, Math.round(-Math.log10(res) + 0.49)));

function Digital({ lines }: { lines: string[] }) {
  return <div className="lens-digital" style={{ fontFamily: 'monospace', background: '#10261a', color: '#7CFC9A', padding: '0.4rem 0.6rem', borderRadius: 6, fontSize: '1.4rem' }}>{lines.map((l) => <div key={l}>{l}</div>)}</div>;
}

const COLORS: Record<'v' | 'i' | 'tau' | 'w', string> = { v: '#c99a06', i: '#1f7fb8', tau: '#c0502b', w: '#2e9d57' };

/** Trazas de una captura: cuatro franjas con su escala (máximo y mínimo de cada canal). */
function ScopeSvg({ run }: { run: ScopeRun }) {
  const W = 360;
  const band = 52;
  const rows = (['v', 'i', 'tau', 'w'] as const).map((c, k) => {
    const d = channelF24(run, c);
    const n = d.x.length;
    if (n < 2) return null;
    let lo = Math.min(...d.x);
    let hi = Math.max(...d.x);
    if (c === 'v' || c === 'i') {
      const m = Math.max(Math.abs(lo), Math.abs(hi), 1e-9);
      lo = -m;
      hi = m;
    } else if (hi - lo < 1e-9) {
      hi += 1e-6;
      lo -= 1e-6;
    }
    const y0 = 6 + k * band;
    const span = Math.max(1e-9, d.t[n - 1] - d.t[0]);
    const step = Math.max(1, Math.floor(n / 600));
    let path = '';
    for (let i = 0; i < n; i += step) path += `${i ? 'L' : 'M'}${(30 + ((d.t[i] - d.t[0]) / span) * (W - 36)).toFixed(1)},${(y0 + (band - 8) * (1 - (d.x[i] - lo) / (hi - lo))).toFixed(1)}`;
    return (
      <g key={c}>
        <rect x={30} y={y0} width={W - 36} height={band - 8} fill="none" stroke="#9aa" strokeWidth={0.5} />
        <text x={4} y={y0 + band / 2} fontSize={12} fill={COLORS[c]}>{c === 'tau' ? 'τ' : c === 'w' ? 'ω' : c}</text>
        <path d={path} fill="none" stroke={COLORS[c]} strokeWidth={1.2} />
      </g>
    );
  });
  return <svg viewBox={`0 0 ${W} ${6 + 4 * band}`} role="img" aria-hidden="true" className="lens-svg">{rows}</svg>;
}

function ReadingLine({ r }: { r: ReadingF24 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  const val = Number.isFinite(r.value) ? `${fmt(r.value, d)} ${r.unit}` : 'OL';
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {t(`f24.kindRead.${r.kind}`)} · {val} <span className="hint">({t('f24.lens.res', { res: fmt(r.resolution, d), unit: r.unit })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f24.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

export function LensF24() {
  const { t } = useTranslation();
  const lens = useF24((s) => s.settings.lens) as F24Lens | null;
  const rt = useF24((s) => s.runtime);
  useF24((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF24 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId) && (lens !== 'torque01' || r.kind === 'torque' || r.kind === 'pin'));
  const close = () => useF24.getState().setSettings({ lens: null });
  const runId = lens === 'scope01' ? (last?.run ?? w.runOrder[w.runOrder.length - 1]) : undefined;
  const run = runId !== undefined ? w.runs[runId] : undefined;
  return (
    <aside className="lens-panel f24-lens" role="dialog" aria-label={t('f24.lens.title')}>
      <header>
        <strong>🔍 {t(`f24.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {run && run.done && <ScopeSvg run={run} />}
      {run && !run.done && <p className="hint">{t('f24.lens.recording')}</p>}
      {last && lens !== 'scope01' && <Digital lines={[Number.isFinite(last.value) ? `${fmt(last.value, decimals(last.resolution))} ${last.unit}` : 'OL']} />}
      {!last && !run && <p className="hint">{t('f24.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f24.lens.note')}</p>
    </aside>
  );
}
