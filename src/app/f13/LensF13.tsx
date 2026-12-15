/**
 * Visor de lectura de F13: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). La regla del péndulo y el transportador (con paralaje si lo hubo), la balanza, la
 * fotopuerta y la pantalla del registrador con la traza del registro y sus crestas: el estudiante elige qué cresta
 * leer. No corrige nada: un detector sin calibrar muestra su distancia equivocada.
 */
import { useTranslation } from 'react-i18next';
import { useF13 } from './store';
import type { F13Lens } from '../../engine/f13/host';
import type { EyeTargetF13 } from '../../engine/f13/F13Lab3D';
import type { F13World, MotionRun, ReadingF13 } from '../../simulation/f13-world/types';
import { crestsF13 } from '../../simulation/f13-world/world';

const LENS_INSTRUMENTS: Record<F13Lens, string[]> = {
  logger01: ['sensor01', 'logger01'], scale01: ['scale01'], protractor01: ['protractor01'], balance01: ['balance01'], gate01: ['gate01'],
};

/** Vista de lectura para lo seleccionado (o el registrador). */
export function lensFor(sel: string | null): F13Lens {
  switch (sel) {
    case 'scale01':
    case 'bob01':
    case 'pivot01':
      return 'scale01';
    case 'protractor01':
      return 'protractor01';
    case 'balance01':
    case 'rack01':
    case 'hanger01':
      return 'balance01';
    case 'gate01':
    case 'pstand01':
      return 'gate01';
    default:
      return 'logger01';
  }
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF13 {
  const l = lensFor(sel);
  return l === 'scale01' ? 'scaleTop' : l;
}

const fmt = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

/** Escala alrededor del valor leído (marcas cada décima, números cada unidad); el índice rojo marca lo que se leyó. */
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

function ReadingLine({ r }: { r: ReadingF13 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f13.lens.target.${r.target}`, { defaultValue: r.target })}`;
  if (r.kind === 'crest' && r.index !== undefined) val += ` · ${t('f13.lens.crestN', { n: r.index, run: r.run })}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f13.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f13.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

/** Traza del registro con sus crestas numeradas: un clic en una cresta registra su lectura (t, d). */
function RunTrace({ run }: { run: MotionRun }) {
  const { t } = useTranslation();
  const crests = crestsF13(run);
  const pts = run.samples.filter((s) => Number.isFinite(s.d));
  if (pts.length < 2) return <p className="hint">{t('f13.lens.noRun')}</p>;
  const T = Math.max(1, pts[pts.length - 1].t);
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of pts) {
    lo = Math.min(lo, p.d);
    hi = Math.max(hi, p.d);
  }
  const pad = Math.max(0.003, (hi - lo) * 0.12);
  lo -= pad;
  hi += pad;
  const X = (tt: number) => 8 + (tt / T) * 664;
  const Y = (d: number) => 118 - ((d - lo) / (hi - lo)) * 108;
  const read = (n: number) => useF13.getState().stage?.controller.readCrest(n, run.id);
  return (
    <div>
      <svg viewBox="0 0 680 128" role="img" aria-label={t('f13.lens.trace', { run: run.id })} className="lens-svg" style={{ background: '#10261a' }}>
        <polyline fill="none" stroke="#7CFC9A" strokeWidth={1.4} points={pts.map((p) => `${X(p.t).toFixed(1)},${Y(p.d).toFixed(1)}`).join(' ')} />
        {crests.map((c, i) => (
          <g key={i} style={{ cursor: 'pointer' }} onClick={() => read(i + 1)}>
            <circle cx={X(c.t)} cy={Y(c.d)} r={5} fill="#f0d36e" />
            {(i === 0 || (i + 1) % 5 === 0 || i === crests.length - 1) && <text x={X(c.t)} y={Y(c.d) - 8} fontSize={11} fill="#f0d36e" textAnchor="middle">{i + 1}</text>}
          </g>
        ))}
      </svg>
      <p className="hint">{t('f13.lens.crests', { n: crests.length, run: run.id, rate: run.rateHz })}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
        {crests.slice(0, 16).map((_, i) => <button key={i} className="btn small" onClick={() => read(i + 1)}>{i + 1}</button>)}
      </div>
    </div>
  );
}

function lastRun(w: F13World): MotionRun | null {
  const id = w.recording ?? w.runOrder[w.runOrder.length - 1];
  return id === undefined || id === null ? null : (w.runs[id] ?? null);
}

export function LensF13() {
  const { t } = useTranslation();
  const lens = useF13((s) => s.settings.lens) as F13Lens | null;
  const rt = useF13((s) => s.runtime);
  useF13((s) => s.version);
  if (!lens || !rt) return null;
  const w = rt.world;
  const inst = LENS_INSTRUMENTS[lens] ?? [];
  const last: ReadingF13 | undefined = [...w.readingOrder].reverse().map((id) => w.readings[id]).find((r) => inst.includes(r.instrumentId));
  const close = () => useF13.getState().setSettings({ lens: null });
  const ok = !!last && Number.isFinite(last.value);
  const run = lastRun(w);
  return (
    <aside className="lens-panel f13-lens" role="dialog" aria-label={t('f13.lens.title')}>
      <header>
        <strong>🔍 {t(`f13.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {lens === 'scale01' && ok && <ScaleSvg v={last!.value} unit="" />}
      {lens === 'protractor01' && ok && <ScaleSvg v={last!.value} unit="°" />}
      {lens === 'balance01' && last && <Digital lines={[`${fmt(last.value, 2)} g`]} />}
      {lens === 'gate01' && last && <Digital lines={[`T ${fmt(last.value, 4)} s`]} />}
      {lens === 'logger01' && last && <Digital lines={[last.kind === 'crest' ? `t ${fmt(last.value, 3)} s · d ${fmt(last.aux, 3)} m` : `d ${fmt(last.value, decimals(last.resolution))} m`]} />}
      {lens === 'logger01' && run && !w.recording && <RunTrace run={run} />}
      {lens === 'logger01' && w.recording !== null && <p className="hint">{t('f13.lens.recording')}</p>}
      {!last && <p className="hint">{t('f13.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f13.lens.note')}</p>
    </aside>
  );
}
