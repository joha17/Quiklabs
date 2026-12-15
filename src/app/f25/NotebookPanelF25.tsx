import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF25 } from './store';
import {
  CALC_FIELDS_F25, CALC_UNITS_F25, CALC_WITH_U_F25, INSTRUMENTS_F25, MCQ1_OPTIONS_F25, MCQ2_OPTIONS_F25, MCQ3_OPTIONS_F25, QUESTIONS_F25,
  type CalcEntry, type CalcFieldF25, type Entry, type F25Notebook,
} from '../../practices/practice-f25/notebook';
import type { F25World, ReadingF25 } from '../../simulation/f25-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'comp' | 'rise' | 'steady' | 'decay' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'comp', 'rise', 'steady', 'decay', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF25) => Math.max(0, Math.min(8, Math.round(-Math.log10(r.resolution) + 0.01)));
const warnOf = (r: ReadingF25) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F25World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
const TARGET: Record<string, string> = { L: 'en la bobina', R: 'en R', series: 'en serie', source: 'en la fuente', S: 'en la fuente', I: 'corriente' };
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (registro, canal, instante o nivel, puntas). */
const showOf = (r: ReadingF25) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.kind === 'trace') parts.push(`registro ${r.run} · ${(r.channel ?? '').toUpperCase()} · t = ${fmt(r.aux, 4)} s`);
  else if (r.kind === 'crossing') parts.push(`registro ${r.run} · ${(r.channel ?? '').toUpperCase()} · nivel ${fmt(r.aux, 3)} ${r.channel === 'ch2' ? 'A' : 'V'}`);
  else if (r.target) parts.push(TARGET[r.target] ?? r.target);
  return parts.join(' · ');
};

/**
 * Libreta digital de F25: cada dato bruto (resistencias y tensión del multímetro, cursores y cruces del osciloscopio)
 * se importa de una lectura con su id; τ, R_total, L, I∞, U, sus unidades y las incertidumbres los escribe el
 * estudiante. La libreta no calcula.
 */
export function NotebookPanelF25() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF25((s) => s.notebook);
  const setNb = useF25((s) => s.setNotebook);
  const toggle = useF25((s) => s.toggleNotebook);
  const savedAt = useF25((s) => s.savedAt);
  useF25((s) => s.version);
  const rt = useF25((s) => s.runtime);
  const attemptId = useF25((s) => s.attemptId);
  const wanted = useF25((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF25) => boolean) => all.filter(pred);
  const label = (r: ReadingF25) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F25Notebook, patch: Partial<Entry>) => void, opts: ReadingF25[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f25.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f25.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F25Notebook, v: string) => void, area = true) => {
    const idf = `f25-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f25.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF25[], path: string, set: (n: F25Notebook, id: string | null) => void, show: (r: ReadingF25) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F25Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF25['kind']) => of((r) => r.kind === k);
  const ohms = kind('ohm');
  const volts = kind('volt');
  const traces = kind('trace');
  const crossings = kind('crossing');
  const amps = traces.filter((r) => r.channel === 'ch2');
  const vTraces = traces.filter((r) => r.channel === 'ch1');
  const calcCell = (k: CalcFieldF25) => {
    const e: CalcEntry = nb.calc[k];
    const lab = t(`f25.nb.calc.${k}`);
    return (
      <div className="cell" key={k}>
        {cell(lab, e, `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F25.includes(k))}
        <select aria-label={`${lab} — ${t('f25.nb.unit')}`} value={e.unit} onChange={(ev) => setNb((n) => { n.calc[k].unit = ev.target.value; }, `calc.${k}.unit`, e.unit, ev.target.value)}>
          <option value="">{t('f25.nb.unit')}</option>
          {Object.keys(CALC_UNITS_F25[k]).map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      </div>
    );
  };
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f25-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f25.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f25.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f25.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f25.nb.instrument')}</th><th>{t('f25.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f25.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F25.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f25.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f25.nb.inst.${k}`)} ${t('f25.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f25.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f25.nb.inst.${k}`)} ${t('f25.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f25.nb.st.${s}`)}</option>)}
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
            <p className="hint">{t('f25.nb.compLead')}</p>
            {table([t('f25.nb.rL'), t('f25.nb.r'), t('f25.nb.lNom'), t('f25.nb.rSense')], [[
              pick('R_L', nb.comp.rLId, ohms, 'comp.rLId', (n, id) => { n.comp.rLId = id; }),
              pick('R', nb.comp.rId, ohms, 'comp.rId', (n, id) => { n.comp.rId = id; }),
              num('L nominal', nb.comp.lNom, 'comp.lNom', (n, v) => { n.comp.lNom = v; }),
              num('R sensor', nb.comp.rSense, 'comp.rSense', (n, v) => { n.comp.rSense = v; }),
            ]])}
          </>
        )}
        {tab === 'rise' && (
          <>
            <p className="hint">{t('f25.nb.riseLead')}</p>
            {table(['#', t('f25.nb.iInf'), t('f25.nb.cross63'), 'τ (s)'], nb.riseRows.map((row, i) => [
              i + 1,
              pick(`I∞ ${i + 1}`, row.infId, amps, `riseRows.${i}.infId`, (n, id) => { n.riseRows[i].infId = id; }),
              pick(`t63 ${i + 1}`, row.crossId, crossings, `riseRows.${i}.crossId`, (n, id) => { n.riseRows[i].crossId = id; }),
              num(`τ ${i + 1}`, row.tau, `riseRows.${i}.tau`, (n, v) => { n.riseRows[i].tau = v; }),
            ]))}
          </>
        )}
        {tab === 'steady' && (
          <>
            <p className="hint">{t('f25.nb.steadyLead')}</p>
            {table([t('f25.nb.vL'), t('f25.nb.vR')], [[
              pick('vL', nb.steady.vLId, vTraces, 'steady.vLId', (n, id) => { n.steady.vLId = id; }),
              pick('vR', nb.steady.vRId, volts, 'steady.vRId', (n, id) => { n.steady.vRId = id; }),
            ]])}
          </>
        )}
        {tab === 'decay' && (
          <>
            <p className="hint">{t('f25.nb.decayLead')}</p>
            {table(['#', t('f25.nb.i0'), t('f25.nb.cross37'), 'R', 'τ (s)'], nb.decayRows.map((row, i) => [
              i + 1,
              pick(`I0 ${i + 1}`, row.i0Id, amps, `decayRows.${i}.i0Id`, (n, id) => { n.decayRows[i].i0Id = id; }),
              pick(`t37 ${i + 1}`, row.crossId, crossings, `decayRows.${i}.crossId`, (n, id) => { n.decayRows[i].crossId = id; }),
              pick(`R ${i + 1}`, row.rId, ohms, `decayRows.${i}.rId`, (n, id) => { n.decayRows[i].rId = id; }),
              num(`τ ${i + 1}`, row.tau, `decayRows.${i}.tau`, (n, v) => { n.decayRows[i].tau = v; }),
            ]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f25.nb.calcLead')}</p>
            {CALC_FIELDS_F25.map(calcCell)}
            <h3>{t('f25.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F25], ['mcq2', MCQ2_OPTIONS_F25], ['mcq3', MCQ3_OPTIONS_F25]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f25.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f25-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f25.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F25.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f25.nb.instrument')}</th><th>{t('f25.nb.value')}</th><th>{t('f25.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f25.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f25.flag.${f.split(':').pop()}`, { defaultValue: f })).join(', ')}</td>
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
