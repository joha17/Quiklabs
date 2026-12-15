/**
 * Visor de lectura de F19: amplía lo que se acaba de leer y lo dibuja con la lectura registrada (la que produjo el
 * dominio con la técnica real). La regla (con paralaje si lo hubo), las pantallas del dinamómetro, la balanza, el
 * termómetro y el generador, y la pantalla del registrador con las trazas del último registro: el estudiante elige qué
 * pulso o qué máximo de la envolvente leer y pide amplitud o frecuencia. No corrige nada: un sensor sin calibrar
 * muestra su amplitud equivocada y un registro con muestreo pobre muestra el alias.
 */
import { useTranslation } from 'react-i18next';
import { useF19 } from './store';
import type { F19Lens } from '../../engine/f19/host';
import type { EyeTargetF19 } from '../../engine/f19/F19Lab3D';
import type { F19World, ReadingF19, WaveRun } from '../../simulation/f19-world/types';
import { channelF19, envelopeMaximaF19, pulsesF19 } from '../../simulation/f19-world/world';

const LENS_INSTRUMENTS: Record<F19Lens, string[]> = {
  logger01: ['logger01', 'sens1', 'sens2', 'mic02'], ruler: ['ruler01', 'mic01'], dyn01: ['dyn01'], balance01: ['balance01'], thermo01: ['thermo01'], generator01: ['generator01'],
};

/** Vista de lectura para lo seleccionado. */
export function lensFor(sel: string | null): F19Lens {
  switch (sel) {
    case 'dyn01':
    case 'support01':
      return 'dyn01';
    case 'balance01':
    case 'spool01':
      return 'balance01';
    case 'thermo01':
    case 'heater01':
      return 'thermo01';
    case 'generator01':
    case 'exciter01':
      return 'generator01';
    case 'ruler01':
    case 'sens1':
    case 'sens2':
    case 'mic01':
      return 'ruler';
    default:
      return 'logger01';
  }
}

/** Vista de lectura (de frente, sin paralaje) para lo seleccionado. */
export function eyeTargetFor(sel: string | null): EyeTargetF19 {
  switch (sel) {
    case 'sens1':
      return 'ruler:s1';
    case 'sens2':
      return 'ruler:s2';
    case 'mic01':
    case 'tube01':
      return 'ruler:mic';
    case 'ruler01':
      return 'ruler:length';
    case 'dyn01':
    case 'support01':
      return 'dyn01';
    case 'balance01':
    case 'spool01':
      return 'balance01';
    case 'thermo01':
    case 'heater01':
      return 'thermo01';
    case 'generator01':
    case 'exciter01':
      return 'generator01';
    default:
      return 'logger01';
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

function ReadingLine({ r }: { r: ReadingF19 }) {
  const { t } = useTranslation();
  const d = decimals(r.resolution);
  let val = `${fmt(r.value, d)} ${r.unit}`;
  if (r.target) val += ` · ${t(`f19.lens.target.${r.target}`, { defaultValue: r.target })}`;
  if ((r.kind === 'arrival' || r.kind === 'envelope') && r.index !== undefined) val += ` · ${t(r.kind === 'arrival' ? 'f19.lens.pulseN' : 'f19.lens.maxN', { n: r.index, ch: r.channel ?? '', run: r.run })}`;
  return (
    <p className="lens-reading">
      <strong>{r.id}</strong> · {val} <span className="hint">({t('f19.lens.res', { res: fmt(r.resolution, d) })})</span>
      {r.qualityFlags.length > 0 && <span className="pending"> ⚠ {r.qualityFlags.map((f) => t(`f19.flag.${f}`)).join(', ')}</span>}
    </p>
  );
}

const CH_COLOR: Record<string, string> = { s1: '#7CFC9A', s2: '#6ec8f0', m1: '#f0d36e', m2: '#f08a6e' };
const CHANNELS: Record<string, string[]> = { string: ['s1', 's2'], tube: ['m1'], forks: ['m2'] };

/** Trazas del registro con sus pulsos (o los máximos de la envolvente) numerados: un clic registra la lectura. */
function RunTrace({ run }: { run: WaveRun }) {
  const { t } = useTranslation();
  const ctl = () => useF19.getState().stage?.controller;
  const chans = CHANNELS[run.input] ?? [];
  const data = chans.map((c) => ({ c, ...channelF19(run, c) })).filter((d) => d.x.length > 1);
  if (!data.length) return <p className="hint">{t('f19.lens.noRun')}</p>;
  const t0 = data[0].t[0];
  const T = Math.max(1e-6, data[0].t[data[0].t.length - 1] - t0);
  let hi = 1e-12;
  for (const d of data) for (const v of d.x) if (Number.isFinite(v)) hi = Math.max(hi, Math.abs(v));
  const X = (tt: number) => 8 + ((tt - t0) / T) * 664;
  const Y = (v: number) => 64 - (v / hi) * 54;
  const poly = (d: { t: number[]; x: number[] }) => {
    const stride = Math.max(1, Math.floor(d.x.length / 1400));
    const pts: string[] = [];
    for (let i = 0; i < d.x.length; i += stride) if (Number.isFinite(d.x[i])) pts.push(`${X(d.t[i]).toFixed(1)},${Y(d.x[i]).toFixed(1)}`);
    return pts.join(' ');
  };
  const forks = run.input === 'forks';
  const maxima = forks ? envelopeMaximaF19(run) : [];
  const pulses = forks ? [] : data.map((d) => ({ c: d.c, p: pulsesF19(run, d.c).slice(0, 8) }));
  // La envolvente se dibuja en Pa: los máximos están en la misma escala que la traza del micrófono.
  return (
    <div>
      <svg viewBox="0 0 680 128" role="img" aria-label={t('f19.lens.trace', { run: run.id })} className="lens-svg" style={{ background: '#10261a' }}>
        <line x1={8} x2={672} y1={64} y2={64} stroke="#24402e" />
        {data.map((d) => <polyline key={d.c} fill="none" stroke={CH_COLOR[d.c]} strokeWidth={1.2} points={poly(d)} />)}
        {pulses.map(({ c, p }) => p.map((q, i) => (
          <g key={`${c}${i}`} style={{ cursor: 'pointer' }} onClick={() => ctl()?.readArrival(c, i + 1, run.id)}>
            <circle cx={X(q.t)} cy={Y(q.v)} r={5} fill={CH_COLOR[c]} stroke="#10261a" />
            <text x={X(q.t)} y={Y(q.v) - 8 * Math.sign(q.v || 1)} fontSize={11} fill={CH_COLOR[c]} textAnchor="middle">{i + 1}</text>
          </g>
        )))}
        {maxima.slice(0, 12).map((m, i) => (
          <g key={i} style={{ cursor: 'pointer' }} onClick={() => ctl()?.readEnvelope(i + 1, run.id)}>
            <circle cx={X(m.t)} cy={Y(m.A)} r={5} fill="#f0d36e" />
            <text x={X(m.t)} y={Y(m.A) - 8} fontSize={11} fill="#f0d36e" textAnchor="middle">{i + 1}</text>
          </g>
        ))}
      </svg>
      <p className="hint">{t('f19.lens.run', { run: run.id, rate: run.rateHz, ms: fmt(T * 1000, 0) })}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
        {pulses.map(({ c, p }) => p.map((_, i) => <button key={`${c}${i}`} className="btn small" onClick={() => ctl()?.readArrival(c, i + 1, run.id)}>{c} · {i + 1}</button>))}
        {maxima.slice(0, 8).map((_, i) => <button key={i} className="btn small" onClick={() => ctl()?.readEnvelope(i + 1, run.id)}>{t('f19.lens.max')} {i + 1}</button>)}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginTop: '0.3rem' }}>
        {run.input === 'string' && chans.map((c) => <button key={c} className="btn small" onClick={() => ctl()?.readAmplitude(c, run.id)}>{t('f19.lens.amplitude', { ch: c })}</button>)}
        {run.input !== 'string' && <button className="btn small" onClick={() => ctl()?.readFrequency(run.id)}>{t('f19.lens.frequency')}</button>}
      </div>
    </div>
  );
}

function digitalLine(r: ReadingF19): string {
  const d = decimals(r.resolution);
  switch (r.kind) {
    case 'arrival':
      return `${r.channel ?? ''} t ${fmt(r.value * 1000, Math.max(0, d - 3))} ms · ${r.aux === -1 ? '−' : '+'}`;
    case 'envelope':
      return `t ${fmt(r.value, d)} s · A ${fmt(r.aux, 3)} Pa`;
    case 'amplitude':
      return `${r.channel ?? ''} A ${fmt(r.value, d)} mm`;
    case 'frequency':
      return `f ${fmt(r.value, d)} Hz`;
    default:
      return `${fmt(r.value, d)} ${r.unit}`;
  }
}

function lastRun(w: F19World): WaveRun | null {
  const id = w.recording ?? w.runOrder[w.runOrder.length - 1];
  return id === undefined || id === null ? null : (w.runs[id] ?? null);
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
  const run = lastRun(w);
  return (
    <aside className="lens-panel f19-lens" role="dialog" aria-label={t('f19.lens.title')}>
      <header>
        <strong>🔍 {t(`f19.lens.of.${lens}`)}</strong>
        <button className="x" aria-label={t('common.close')} onClick={close}>×</button>
      </header>
      {lens === 'ruler' && ok && <ScaleSvg v={last!.value} unit="" />}
      {lens !== 'ruler' && last && <Digital lines={[digitalLine(last)]} />}
      {lens === 'logger01' && run && w.recording === null && <RunTrace run={run} />}
      {lens === 'logger01' && w.recording !== null && <p className="hint">{t('f19.lens.recording')}</p>}
      {!last && <p className="hint">{t('f19.lens.none')}</p>}
      {last && <ReadingLine r={last} />}
      <p className="hint">{t('f19.lens.note')}</p>
    </aside>
  );
}
