import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF19 } from './store';
import {
  CALC_FIELDS_F19, CALC_UNIT_F19, CALC_WITH_U_F19, COMP_CHOICES_F19, INSTRUMENTS_F19, MCQ1_OPTIONS_F19, MCQ2_OPTIONS_F19, QUESTIONS_F19, SETUP_FIELDS_F19,
  SETUP_UNIT_F19, type CurveTable, type Entry, type F19Notebook,
} from '../../practices/practice-f19/notebook';
import { COMP_IDS, type F19World, type ReadingF19 } from '../../simulation/f19-world/types';
import { downloadJson } from '../persistence';
import { t as tt } from '../i18n';

type Tab = 'setup' | 'examine' | 'curve' | 'second' | 'lamp' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'examine', 'curve', 'second', 'lamp', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF19) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF19) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F19World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (componente, punto de operación, rango). */
const showOf = (r: ReadingF19) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.target) parts.push(tt(`f19.lens.target.${r.target}`, { defaultValue: tt(`f19.obj.${r.target}`, { defaultValue: r.target }) }));
  if (r.kind === 'voltage' || r.kind === 'current') parts.push(`${tt('f19.nb.point')} ${r.setup?.point ?? '—'}`);
  return parts.join(' · ');
};

/**
 * Libreta digital de F19: cada dato bruto (continuidad, R de cada componente, V e I de cada punto, temperatura) se
 * importa de una lectura con su id; P, R, la temperatura del filamento, los ajustes y las incertidumbres los escribe el
 * estudiante. La libreta no calcula.
 */
export function NotebookPanelF19() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF19((s) => s.notebook);
  const setNb = useF19((s) => s.setNotebook);
  const toggle = useF19((s) => s.toggleNotebook);
  const savedAt = useF19((s) => s.savedAt);
  useF19((s) => s.version);
  const rt = useF19((s) => s.runtime);
  const attemptId = useF19((s) => s.attemptId);
  const wanted = useF19((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF19) => boolean) => all.filter(pred);
  const label = (r: ReadingF19) => `${r.id} · ${showOf(r)}${warnOf(r)}`;
  const cell = (lab: string, e: Entry, path: string, set: (n: F19Notebook, patch: Partial<Entry>) => void, opts: ReadingF19[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f19.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f19.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F19Notebook, v: string) => void, area = true) => {
    const idf = `f19-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f19.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF19[], path: string, set: (n: F19Notebook, id: string | null) => void, show: (r: ReadingF19) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F19Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF19['kind']) => of((r) => r.kind === k);
  const ohms = kind('resistance');
  const volts = of((r) => r.kind === 'voltage' || r.kind === 'supply');
  const amps = kind('current');
  const temps = kind('temperature');
  const table = (head: React.ReactNode[], rows: React.ReactNode[][]) => (
    <div className="table-scroll">
      <table className="data">
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
  const compSel = (key: 'curve' | 'second', tb: CurveTable) => (
    <label className="field" key={`${key}.comp`}>
      {t('f19.nb.comp')}{' '}
      <select aria-label={t('f19.nb.comp')} value={tb.comp} onChange={(e) => setNb((n) => { n[key].comp = e.target.value; }, `${key}.comp`, tb.comp, e.target.value)}>
        <option value="">{t('nb.choose')}</option>
        {COMP_CHOICES_F19.map((c) => <option key={c} value={c}>{t(`f19.obj.${c}`)}</option>)}
      </select>
    </label>
  );
  const curveTab = (key: 'curve' | 'second') => {
    const tb = nb[key];
    return (
      <>
        <p className="hint">{t(`f19.nb.${key}Lead`)}</p>
        {compSel(key, tb)}
        {table(['#', 'V', 'I', 'P (W)'], tb.rows.map((row, i) => [
          i + 1,
          pick(`V ${i + 1}`, row.vId, volts, `${key}.rows.${i}.vId`, (n, id) => { n[key].rows[i].vId = id; }),
          pick(`I ${i + 1}`, row.iId, amps, `${key}.rows.${i}.iId`, (n, id) => { n[key].rows[i].iId = id; }),
          num(`P ${i + 1}`, row.p, `${key}.rows.${i}.p`, (n, v) => { n[key].rows[i].p = v; }),
        ]))}
      </>
    );
  };

  return (
    <aside className="drawer notebook" aria-label={t('nb.title')}>
      <div className="drawer-head">
        <h2>📓 {t('nb.title')}</h2>
        <span style={{ flex: 1 }} />
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f19-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f19.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f19.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f19.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f19.nb.instrument')}</th><th>{t('f19.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f19.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F19.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f19.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f19.nb.inst.${k}`)} ${t('f19.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f19.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f19.nb.inst.${k}`)} ${t('f19.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f19.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f19.nb.setup')}</h3>
            {SETUP_FIELDS_F19.map((k) => cell(`${t(`f19.nb.setupF.${k}`)} (${SETUP_UNIT_F19[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), [], false))}
          </>
        )}
        {tab === 'examine' && (
          <>
            <p className="hint">{t('f19.nb.examineLead')}</p>
            {table([t('f19.nb.cont'), t('f19.nb.bus')], [[
              pick('cont', nb.examine.contId, ohms, 'examine.contId', (n, id) => { n.examine.contId = id; }),
              pick('bus', nb.examine.busId, ohms, 'examine.busId', (n, id) => { n.examine.busId = id; }),
            ]])}
            {table([t('f19.nb.component'), t('f19.nb.r0')], COMP_IDS.map((c) => [
              t(`f19.obj.${c}`),
              pick(`R0 ${c}`, nb.examine.r0[c], ohms, `examine.r0.${c}`, (n, id) => { n.examine.r0[c] = id; }),
            ]))}
          </>
        )}
        {tab === 'curve' && curveTab('curve')}
        {tab === 'second' && curveTab('second')}
        {tab === 'lamp' && (
          <>
            <p className="hint">{t('f19.nb.lampLead')}</p>
            {table(['#', 'V', 'I', 'R (Ω)', 'T (°C)'], nb.lamp.map((row, i) => [
              i + 1,
              pick(`V ${i + 1}`, row.vId, volts, `lamp.${i}.vId`, (n, id) => { n.lamp[i].vId = id; }),
              pick(`I ${i + 1}`, row.iId, amps, `lamp.${i}.iId`, (n, id) => { n.lamp[i].iId = id; }),
              num(`R ${i + 1}`, row.r, `lamp.${i}.r`, (n, v) => { n.lamp[i].r = v; }),
              num(`T ${i + 1}`, row.tFil, `lamp.${i}.tFil`, (n, v) => { n.lamp[i].tFil = v; }),
            ]))}
            <h3>{t('f19.nb.tempTitle')}</h3>
            {pick(t('f19.nb.tempTitle'), nb.tempId, temps, 'tempId', (n, id) => { n.tempId = id; })}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f19.nb.calcLead')}</p>
            {CALC_FIELDS_F19.map((k) => cell(`${t(`f19.nb.calc.${k}`)}${CALC_UNIT_F19[k] ? ` (${CALC_UNIT_F19[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F19.includes(k)))}
            <h3>{t('f19.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F19], ['mcq2', MCQ2_OPTIONS_F19]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f19.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f19-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f19.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F19.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f19.nb.instrument')}</th><th>{t('f19.nb.value')}</th><th>{t('f19.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f19.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f19.flag.${f}`)).join(', ')}</td>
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
