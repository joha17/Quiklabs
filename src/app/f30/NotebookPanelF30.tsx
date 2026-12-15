import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF30 } from './store';
import {
  CALC_FIELDS_F30, CALC_UNIT_F30, CALC_WITH_U_F30, INSTRUMENTS_F30, LENGTH_CALC_F30, LENGTH_UNITS_F30, MCQ1_OPTIONS_F30, MCQ2_OPTIONS_F30, MCQ3_OPTIONS_F30,
  QUESTIONS_F30, type Entry, type F30Notebook,
} from '../../practices/practice-f30/notebook';
import type { F30World, ReadingF30 } from '../../simulation/f30-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'align' | 'single' | 'double' | 'distance' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'align', 'single', 'double', 'distance', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF30) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF30) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F30World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
const MODULE_ES: Record<string, string> = { red: 'rojo', green: 'verde', violet: 'violeta', white: 'blanca' };
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (barrido, rasgo, módulo, par). */
const showOf = (r: ReadingF30) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.kind === 'feature') parts.push(`barrido ${r.run} · ${r.channel === 'min' ? 'mínimo' : 'máximo'} ${r.index! > 0 ? '+' : ''}${r.index}`);
  else if (r.kind === 'wavelength' && r.target) parts.push(MODULE_ES[r.target] ?? r.target);
  else if (r.kind === 'label') parts.push(`par ${r.channel ?? '—'}`);
  else if (r.kind === 'distance' && r.target) parts.push(r.target === 'carriage' ? 'desde el índice del carro' : 'desde las rendijas');
  else if (r.kind === 'spot') parts.push('tarjeta');
  else if (r.kind === 'intensity') parts.push(`y ${fmt(r.aux, 2)} mm`);
  return parts.join(' · ');
};

/**
 * Libreta digital de F30: cada dato bruto (puntos del haz, ancho del tambor, etiqueta del par, distancias, λ del
 * módulo y posiciones de los mínimos y máximos) se importa de una lectura con su id; el orden, la semidistancia, a, d,
 * la pendiente, las razones, N_F y las incertidumbres los escribe el estudiante. La libreta no calcula.
 */
export function NotebookPanelF30() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF30((s) => s.notebook);
  const setNb = useF30((s) => s.setNotebook);
  const toggle = useF30((s) => s.toggleNotebook);
  const savedAt = useF30((s) => s.savedAt);
  useF30((s) => s.version);
  const rt = useF30((s) => s.runtime);
  const attemptId = useF30((s) => s.attemptId);
  const wanted = useF30((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF30) => boolean) => all.filter(pred);
  const label = (r: ReadingF30) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F30Notebook, patch: Partial<Entry>) => void, opts: ReadingF30[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f30.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f30.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F30Notebook, v: string) => void, area = true) => {
    const idf = `f30-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f30.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF30[], path: string, set: (n: F30Notebook, id: string | null) => void, show: (r: ReadingF30) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F30Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF30['kind']) => of((r) => r.kind === k);
  const spots = kind('spot');
  const widths = kind('width');
  const labels = kind('label');
  const dists = kind('distance');
  const lambdas = kind('wavelength');
  const feats = kind('feature');
  const mins = feats.filter((r) => r.channel === 'min');
  const maxs = feats.filter((r) => r.channel === 'max' && r.index !== 0);
  const unitSel = (aria: string, value: string, path: string, set: (n: F30Notebook, v: string) => void) => (
    <select aria-label={aria} value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)}>
      <option value="">—</option>
      {LENGTH_UNITS_F30.map((u) => <option key={u} value={u}>{u}</option>)}
    </select>
  );
  const table = (head: React.ReactNode[], rows: React.ReactNode[][]) => (
    <div className="table-scroll">
      <table className="data">
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );

  return (
    <aside className="drawer notebook" aria-label={t('nb.title')}>
      <div className="drawer-head">
        <h2>📓 {t('nb.title')}</h2>
        <span style={{ flex: 1 }} />
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f30-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f30.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f30.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f30.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f30.nb.instrument')}</th><th>{t('f30.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f30.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F30.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f30.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f30.nb.inst.${k}`)} ${t('f30.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f30.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f30.nb.inst.${k}`)} ${t('f30.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f30.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        {tab === 'align' && (
          <>
            <p className="hint">{t('f30.nb.alignLead')}</p>
            {table([t('f30.nb.spotNear'), t('f30.nb.spotFar')], [[
              pick(t('f30.nb.spotNear'), nb.align.nearId, spots, 'align.nearId', (n, id) => { n.align.nearId = id; }),
              pick(t('f30.nb.spotFar'), nb.align.farId, spots, 'align.farId', (n, id) => { n.align.farId = id; }),
            ]])}
          </>
        )}
        {tab === 'single' && (
          <>
            <p className="hint">{t('f30.nb.singleLead')}</p>
            {table(['#', t('f30.nb.width'), 'D', 'λ', t('f30.nb.minPlus'), t('f30.nb.minMinus')], nb.singleRows.map((row, i) => [
              i + 1,
              pick(`a ${i + 1}`, row.wId, widths, `singleRows.${i}.wId`, (n, id) => { n.singleRows[i].wId = id; }),
              pick(`D ${i + 1}`, row.dId, dists, `singleRows.${i}.dId`, (n, id) => { n.singleRows[i].dId = id; }),
              pick(`λ ${i + 1}`, row.lId, lambdas, `singleRows.${i}.lId`, (n, id) => { n.singleRows[i].lId = id; }),
              pick(`+m ${i + 1}`, row.plusId, mins, `singleRows.${i}.plusId`, (n, id) => { n.singleRows[i].plusId = id; }),
              pick(`−m ${i + 1}`, row.minusId, mins, `singleRows.${i}.minusId`, (n, id) => { n.singleRows[i].minusId = id; }),
            ]))}
            {table(['#', 'm', 'y (mm)', 'a', t('f30.nb.unit')], nb.singleRows.map((row, i) => [
              i + 1,
              num(`m ${i + 1}`, row.m, `singleRows.${i}.m`, (n, v) => { n.singleRows[i].m = v; }),
              num(`y ${i + 1}`, row.y, `singleRows.${i}.y`, (n, v) => { n.singleRows[i].y = v; }),
              num(`a calc ${i + 1}`, row.a, `singleRows.${i}.a`, (n, v) => { n.singleRows[i].a = v; }),
              unitSel(`a ${t('f30.nb.unit')} ${i + 1}`, row.aUnit, `singleRows.${i}.aUnit`, (n, v) => { n.singleRows[i].aUnit = v; }),
            ]))}
          </>
        )}
        {tab === 'double' && (
          <>
            <p className="hint">{t('f30.nb.doubleLead')}</p>
            {table(['#', t('f30.nb.pair'), 'D', 'λ', t('f30.nb.maxPlus'), t('f30.nb.maxMinus')], nb.doubleRows.map((row, i) => [
              i + 1,
              pick(`par ${i + 1}`, row.pId, labels, `doubleRows.${i}.pId`, (n, id) => { n.doubleRows[i].pId = id; }),
              pick(`D ${i + 1}`, row.dId, dists, `doubleRows.${i}.dId`, (n, id) => { n.doubleRows[i].dId = id; }),
              pick(`λ ${i + 1}`, row.lId, lambdas, `doubleRows.${i}.lId`, (n, id) => { n.doubleRows[i].lId = id; }),
              pick(`+n ${i + 1}`, row.plusId, maxs, `doubleRows.${i}.plusId`, (n, id) => { n.doubleRows[i].plusId = id; }),
              pick(`−n ${i + 1}`, row.minusId, maxs, `doubleRows.${i}.minusId`, (n, id) => { n.doubleRows[i].minusId = id; }),
            ]))}
            {table(['#', 'n', 'Δy (mm)', 'd', t('f30.nb.unit')], nb.doubleRows.map((row, i) => [
              i + 1,
              num(`n ${i + 1}`, row.n, `doubleRows.${i}.n`, (n, v) => { n.doubleRows[i].n = v; }),
              num(`Δy ${i + 1}`, row.dy, `doubleRows.${i}.dy`, (n, v) => { n.doubleRows[i].dy = v; }),
              num(`d calc ${i + 1}`, row.d, `doubleRows.${i}.d`, (n, v) => { n.doubleRows[i].d = v; }),
              unitSel(`d ${t('f30.nb.unit')} ${i + 1}`, row.dUnit, `doubleRows.${i}.dUnit`, (n, v) => { n.doubleRows[i].dUnit = v; }),
            ]))}
          </>
        )}
        {tab === 'distance' && (
          <>
            <p className="hint">{t('f30.nb.distLead')}</p>
            {table(['#', 'D', t('f30.nb.maxPlus'), t('f30.nb.maxMinus'), 'n', 'Δy (mm)'], nb.distRows.map((row, i) => [
              i + 1,
              pick(`D ${i + 1}`, row.dId, dists, `distRows.${i}.dId`, (n, id) => { n.distRows[i].dId = id; }),
              pick(`+n ${i + 1}`, row.plusId, maxs, `distRows.${i}.plusId`, (n, id) => { n.distRows[i].plusId = id; }),
              pick(`−n ${i + 1}`, row.minusId, maxs, `distRows.${i}.minusId`, (n, id) => { n.distRows[i].minusId = id; }),
              num(`n ${i + 1}`, row.n, `distRows.${i}.n`, (n, v) => { n.distRows[i].n = v; }),
              num(`Δy ${i + 1}`, row.dy, `distRows.${i}.dy`, (n, v) => { n.distRows[i].dy = v; }),
            ]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f30.nb.calcLead')}</p>
            {CALC_FIELDS_F30.map((k) => (
              <div key={k} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                {cell(`${t(`f30.nb.calc.${k}`)}${!LENGTH_CALC_F30.includes(k) && CALC_UNIT_F30[k] !== '—' ? ` (${CALC_UNIT_F30[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F30.includes(k))}
                {LENGTH_CALC_F30.includes(k) && unitSel(`${t(`f30.nb.calc.${k}`)} ${t('f30.nb.unit')}`, nb.calc[k].unit, `calc.${k}.unit`, (n, v) => { n.calc[k].unit = v; })}
              </div>
            ))}
            <h3>{t('f30.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F30], ['mcq2', MCQ2_OPTIONS_F30], ['mcq3', MCQ3_OPTIONS_F30]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f30.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f30-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f30.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F30.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f30.nb.instrument')}</th><th>{t('f30.nb.value')}</th><th>{t('f30.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f30.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f30.flag.${f}`, { defaultValue: f })).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </aside>
  );
}
