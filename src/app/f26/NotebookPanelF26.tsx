import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF26 } from './store';
import {
  CALC_FIELDS_F26, CALC_UNITS_F26, CALC_WITH_U_F26, INSTRUMENTS_F26, MCQ1_OPTIONS_F26, MCQ2_OPTIONS_F26, MCQ3_OPTIONS_F26, QUESTIONS_F26, type Entry,
  type F26Notebook,
} from '../../practices/practice-f26/notebook';
import type { F26World, ReadingF26 } from '../../simulation/f26-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'comp' | 'trials' | 'energy' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'comp', 'trials', 'energy', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF26) => Math.max(0, Math.min(8, Math.round(-Math.log10(r.resolution) + 0.01)));
const warnOf = (r: ReadingF26) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F26World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
const TARGET: Record<string, string> = { C: 'en C', L: 'en L', S: 'en S', K: 'en K', AUX: 'en AUX', short: 'en corto' };
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (registro, canal, instante, ciclos, lóbulo, puntas). */
const showOf = (r: ReadingF26) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  const ch = (r.channel ?? '').toUpperCase();
  if (r.kind === 'trace') parts.push(`registro ${r.run} · ${ch} · t = ${fmt(r.aux, 5)} s`);
  else if (r.kind === 'period') parts.push(`registro ${r.run} · ${ch} · ${r.aux} ciclos`);
  else if (r.kind === 'peak') parts.push(`registro ${r.run} · ${ch} · t = ${fmt(r.aux, 5)} s`);
  else if (r.target) parts.push(TARGET[r.target] ?? r.target);
  if (r.setup?.cap || r.setup?.ind) parts.push([r.setup.cap, r.setup.ind].filter(Boolean).join('+'));
  return parts.join(' · ');
};

/**
 * Libreta digital de F26: cada dato bruto (C, L, R y V₀ del multímetro LCR; períodos, picos y cursores del
 * osciloscopio) se importa de una lectura con su id; f, I, las energías, f₀, la diferencia, R efectiva, sus unidades
 * y las incertidumbres los escribe el estudiante. La libreta no calcula.
 */
export function NotebookPanelF26() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF26((s) => s.notebook);
  const setNb = useF26((s) => s.setNotebook);
  const toggle = useF26((s) => s.toggleNotebook);
  const savedAt = useF26((s) => s.savedAt);
  useF26((s) => s.version);
  const rt = useF26((s) => s.runtime);
  const attemptId = useF26((s) => s.attemptId);
  const wanted = useF26((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF26) => boolean) => all.filter(pred);
  const label = (r: ReadingF26) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F26Notebook, patch: Partial<Entry>) => void, opts: ReadingF26[] = [], withU = true, units: string[] = []) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {units.length > 0 && (
        <select aria-label={`${t('f26.nb.unit')} — ${lab}`} value={e.unit} onChange={(ev) => setNb((n) => set(n, { unit: ev.target.value }), `${path}.unit`, e.unit, ev.target.value)}>
          <option value="">{t('f26.nb.unit')}</option>
          {units.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      )}
      {opts.length > 0 && (
        <select aria-label={`${t('f26.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f26.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F26Notebook, v: string) => void, area = true) => {
    const idf = `f26-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f26.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF26[], path: string, set: (n: F26Notebook, id: string | null) => void, show: (r: ReadingF26) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F26Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF26['kind']) => of((r) => r.kind === k);
  const ohms = kind('ohm');
  const volts = kind('volt');
  const caps = kind('cap');
  const inds = kind('ind');
  const traces = kind('trace');
  const periods = kind('period');
  const peaks = kind('peak');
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f26-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f26.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f26.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f26.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f26.nb.instrument')}</th><th>{t('f26.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f26.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F26.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f26.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f26.nb.inst.${k}`)} ${t('f26.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f26.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f26.nb.inst.${k}`)} ${t('f26.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f26.nb.st.${s}`)}</option>)}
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
        {tab === 'comp' && (
          <>
            <p className="hint">{t('f26.nb.compLead')}</p>
            {table(['C (µF)', 'L (mH)', 'R_L (Ω)', 'V₀ (V)'], [[
              pick('C', nb.comp.cId, caps, 'comp.cId', (n, id) => { n.comp.cId = id; }),
              pick('L', nb.comp.lId, inds, 'comp.lId', (n, id) => { n.comp.lId = id; }),
              pick('R', nb.comp.rId, ohms, 'comp.rId', (n, id) => { n.comp.rId = id; }),
              pick('V0', nb.comp.v0Id, volts, 'comp.v0Id', (n, id) => { n.comp.v0Id = id; }),
            ]])}
          </>
        )}
        {tab === 'trials' && (
          <>
            <p className="hint">{t('f26.nb.trialsLead')}</p>
            {table(['#', 'T (s)', t('f26.nb.vpk'), t('f26.nb.ipk'), 'f (Hz)', 'I (A)'], nb.trials.map((row, i) => [
              i + 1,
              pick(`T ${i + 1}`, row.periodId, periods, `trials.${i}.periodId`, (n, id) => { n.trials[i].periodId = id; }),
              pick(`vC pico ${i + 1}`, row.vpkId, peaks, `trials.${i}.vpkId`, (n, id) => { n.trials[i].vpkId = id; }),
              pick(`i pico ${i + 1}`, row.ipkId, peaks, `trials.${i}.ipkId`, (n, id) => { n.trials[i].ipkId = id; }),
              num(`f ${i + 1}`, row.f, `trials.${i}.f`, (n, v) => { n.trials[i].f = v; }),
              num(`I ${i + 1}`, row.I, `trials.${i}.I`, (n, v) => { n.trials[i].I = v; }),
            ]))}
          </>
        )}
        {tab === 'energy' && (
          <>
            <p className="hint">{t('f26.nb.decayLead')}</p>
            {table(nb.decay.pkIds.map((_, i) => `${t('f26.nb.peakN')} ${i + 1}`), [nb.decay.pkIds.map((v, i) => pick(`pico ${i + 1}`, v, peaks, `decay.pkIds.${i}`, (n, id) => { n.decay.pkIds[i] = id; }))])}
            <p className="hint">{t('f26.nb.quarterLead')}</p>
            {table(['v_C (V)', t('f26.nb.iq'), 'U_C (mJ)', 'U_L (mJ)'], [[
              pick('vC T/4', nb.quarter.vId, traces, 'quarter.vId', (n, id) => { n.quarter.vId = id; }),
              pick('i T/4', nb.quarter.iId, traces, 'quarter.iId', (n, id) => { n.quarter.iId = id; }),
              num('U_C', nb.quarter.UC, 'quarter.UC', (n, v) => { n.quarter.UC = v; }),
              num('U_L', nb.quarter.UL, 'quarter.UL', (n, v) => { n.quarter.UL = v; }),
            ]])}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f26.nb.calcLead')}</p>
            {CALC_FIELDS_F26.map((k) => cell(t(`f26.nb.calc.${k}`), nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F26.includes(k), Object.keys(CALC_UNITS_F26[k])))}
            <h3>{t('f26.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F26], ['mcq2', MCQ2_OPTIONS_F26], ['mcq3', MCQ3_OPTIONS_F26]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f26.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f26-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f26.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F26.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f26.nb.instrument')}</th><th>{t('f26.nb.value')}</th><th>{t('f26.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f26.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f26.flag.${f.split(':').pop()}`, { defaultValue: f })).join(', ')}</td>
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
