/**
 * Gráfica opcional de un proceso: una línea por magnitud contra el tiempo de reproducción. Magnitudes con unidades
 * distintas van en gráficas apiladas, nunca con dos ejes. Los valores también están en la tabla de lecturas.
 */
import { useMemo, useRef, useState } from 'react';
import { OBS } from '../../atlas/params';
import type { Series } from './runtime';
import { num, obsName, u, unitName } from './texts';

const W = 300;
const H = 104;
const L = 38;
const R = 8;
const T = 8;
const B = 18;

/** Límites redondos que contienen los datos. */
export function niceRange(lo: number, hi: number): [number, number] {
  if (!(hi > lo)) { const d = Math.abs(hi) || 1; return [lo - d * 0.5, hi + d * 0.5]; }
  const raw = (hi - lo) / 2;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((k) => k * p >= raw)! * p;
  return [Math.floor(lo / step + 1e-9) * step, Math.ceil(hi / step - 1e-9) * step];
}

export function Plot({ series }: { series: Series }) {
  const groups = useMemo(() => {
    const m = new Map<string, number[]>();
    series.ids.forEach((id, i) => m.set(OBS[id].unit, [...(m.get(OBS[id].unit) ?? []), i]));
    return [...m];
  }, [series.ids]);
  if (series.t.length < 2) return <p className="a-empty">{u('plotEmpty')}</p>;
  return <div className="a-plots">{groups.map(([unit, idx]) => <Panel key={unit} series={series} idx={idx} unit={unit} />)}</div>;
}

function Panel({ series, idx, unit }: { series: Series; idx: number[]; unit: string }) {
  const [at, setAt] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const t0 = series.t[0];
  const t1 = series.t[series.t.length - 1];
  const all = idx.flatMap((i) => series.v[i]).filter((x): x is number => x !== null);
  const [lo, hi] = niceRange(Math.min(...all), Math.max(...all));
  const x = (t: number) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const digits = hi - lo >= 20 ? 0 : hi - lo >= 2 ? 1 : 2;
  const k = at ?? series.t.length - 1;
  const move = (e: React.PointerEvent) => {
    const b = ref.current!.getBoundingClientRect();
    const t = t0 + (((e.clientX - b.left) / b.width) * W - L) / (W - L - R) * (t1 - t0);
    let best = 0;
    series.t.forEach((v, i) => { if (Math.abs(v - t) < Math.abs(series.t[best] - t)) best = i; });
    setAt(best);
  };
  const path = (i: number) => {
    let d = '';
    let pen = false;
    series.v[i].forEach((v, j) => {
      if (v === null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${x(series.t[j]).toFixed(1)} ${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  return (
    <figure className="a-plot">
      <figcaption>
        {idx.map((i) => {
          const v = series.v[i][k];
          return (
            <span key={i} className="a-key">
              <i style={{ background: `var(--a-s${i + 1})` }} />
              {obsName(series.ids[i])} <b>{v === null || v === undefined ? '—' : num(v, OBS[series.ids[i]].d)}</b>
            </span>
          );
        })}
        {unit && <span className="a-key-unit">{unitName(unit)}</span>}
      </figcaption>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={u('plotLabel', { n: idx.map((i) => obsName(series.ids[i])).join(', ') })} onPointerMove={move} onPointerLeave={() => setAt(null)}>
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="a-grid" />
            <text x={L - 5} y={y(v) + 3.5} textAnchor="end">{num(v, digits)}</text>
          </g>
        ))}
        <text x={L} y={H - 4}>{num(t0, 0)} s</text>
        <text x={W - R} y={H - 4} textAnchor="end">{num(t1, 0)} s</text>
        {at !== null && <line x1={x(series.t[at])} x2={x(series.t[at])} y1={T} y2={H - B} className="a-cross" />}
        {idx.map((i) => <path key={i} d={path(i)} fill="none" stroke={`var(--a-s${i + 1})`} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />)}
        {idx.map((i) => { const v = series.v[i][k]; return v === null || v === undefined ? null : <circle key={i} cx={x(series.t[k])} cy={y(v)} r="4" fill={`var(--a-s${i + 1})`} className="a-ring" />; })}
      </svg>
    </figure>
  );
}
