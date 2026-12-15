import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF20 } from './store';
import {
  CALC_FIELDS_F20, CALC_UNIT_F20, CALC_WITH_U_F20, INSTRUMENTS_F20, MCQ1_OPTIONS_F20, MCQ2_OPTIONS_F20, NET_IDS_F20, QUESTIONS_F20, RAILS_F20,
  type Entry, type F20Notebook,
} from '../../practices/practice-f20/notebook';
import type { F20World, ReadingF20 } from '../../simulation/f20-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'board' | 'series' | 'parallel' | 'mixed' | 'fault' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'board', 'series', 'parallel', 'mixed', 'fault', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF20) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF20) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F20World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
const INST: Record<string, string> = { meter01: 'multímetro', cs1: 'sensor 1', cs2: 'sensor 2', supply01: 'fuente' };
/** Lo que muestra una lectura en las listas: valor, instrumento y dónde estaban las puntas (o la pieza medida). */
const showOf = (r: ReadingF20) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`, INST[r.instrumentId] ?? r.instrumentId];
  const s = r.setup;
  if (s.across.length) parts.push(`en ${s.across.join(', ')}`);
  else if (r.kind === 'current' && s.series.length) parts.push(`con ${s.series.join(', ')}${s.total ? ' (total)' : ''}`);
  else if (s.holes.some(Boolean)) parts.push(s.holes.map((h) => h ?? '—').join(' → '));
  if (r.kind === 'resistance' && s.network) parts.push('bornes de la red');
  if (s.supplyOn && (r.kind === 'voltage' || r.kind === 'current')) parts.push(`${fmt(s.setV, 1)} V`);
  return parts.join(' · ');
};

/**
 * Libreta digital de F20: cada dato bruto (continuidad, resistencias aisladas y en circuito, corrientes de los
 * sensores y del multímetro, caídas de tensión, tensión de la fuente) se importa de una lectura con su id; R_eq,
 * corrientes predichas, sumas de Kirchhoff, potencias e incertidumbres las escribe el estudiante. La libreta no calcula.
 */
export function NotebookPanelF20() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF20((s) => s.notebook);
  const setNb = useF20((s) => s.setNotebook);
  const toggle = useF20((s) => s.toggleNotebook);
  const savedAt = useF20((s) => s.savedAt);
  useF20((s) => s.version);
  const rt = useF20((s) => s.runtime);
  const attemptId = useF20((s) => s.attemptId);
  const wanted = useF20((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const label = (r: ReadingF20) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F20Notebook, patch: Partial<Entry>) => void, withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
    </div>
  );
  const text = (path: string, value: string, set: (n: F20Notebook, v: string) => void, area = true) => {
    const idf = `f20-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f20.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF20[], path: string, set: (n: F20Notebook, id: string | null) => void) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F20Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );
  const kind = (...k: ReadingF20['kind'][]) => all.filter((r) => k.includes(r.kind));
  const ohms = kind('resistance');
  const amps = kind('current', 'supplyA');
  const volts = kind('voltage', 'supplyV');
  const table = (head: React.ReactNode[], rows: React.ReactNode[][]) => (
    <div className="table-scroll">
      <table className="data">
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
  const S = nb.series;
  const P = nb.parallel;
  const M = nb.mixed;
  const F = nb.fault;

  return (
    <aside className="drawer notebook" aria-label={t('nb.title')}>
      <div className="drawer-head">
        <h2>📓 {t('nb.title')}</h2>
        <span style={{ flex: 1 }} />
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f20-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f20.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f20.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f20.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f20.nb.instrument')}</th><th>{t('f20.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f20.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F20.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f20.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f20.nb.inst.${k}`)} ${t('f20.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f20.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f20.nb.inst.${k}`)} ${t('f20.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f20.nb.st.${s}`)}</option>)}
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
        {tab === 'board' && (
          <>
            <p className="hint">{t('f20.nb.boardLead')}</p>
            {table([t('f20.nb.strip'), t('f20.nb.gap'), t('f20.nb.rail')], [[
              pick(t('f20.nb.strip'), nb.board.stripId, ohms, 'board.stripId', (n, id) => { n.board.stripId = id; }),
              pick(t('f20.nb.gap'), nb.board.gapId, ohms, 'board.gapId', (n, id) => { n.board.gapId = id; }),
              pick(t('f20.nb.rail'), nb.board.railId, ohms, 'board.railId', (n, id) => { n.board.railId = id; }),
            ]])}
            <fieldset className="field">
              <legend>{t('f20.nb.rails')}</legend>
              {RAILS_F20.map((m) => (
                <label key={m} style={{ display: 'block' }}>
                  <input type="radio" name="f20-rails" value={m} checked={nb.board.rails === m} onChange={() => setNb((n) => { n.board.rails = m; }, 'board.rails', nb.board.rails, m)} /> {t(`f20.nb.railsOpt.${m}`)}
                </label>
              ))}
            </fieldset>
          </>
        )}
        {tab === 'series' && (
          <>
            <p className="hint">{t('f20.nb.seriesLead')}</p>
            {table(['R_a', 'R_b'], [[
              pick('Ra', S.raId, ohms, 'series.raId', (n, id) => { n.series.raId = id; }),
              pick('Rb', S.rbId, ohms, 'series.rbId', (n, id) => { n.series.rbId = id; }),
            ]])}
            {table([t('f20.nb.iBefore'), t('f20.nb.iAfter')], [[
              pick('I1', S.iId, amps, 'series.iId', (n, id) => { n.series.iId = id; }),
              pick('I2', S.i2Id, amps, 'series.i2Id', (n, id) => { n.series.i2Id = id; }),
            ]])}
            {table(['V_a', 'V_b', 'V_s'], [[
              pick('Va', S.v1Id, volts, 'series.v1Id', (n, id) => { n.series.v1Id = id; }),
              pick('Vb', S.v2Id, volts, 'series.v2Id', (n, id) => { n.series.v2Id = id; }),
              pick('Vs', S.vsId, volts, 'series.vsId', (n, id) => { n.series.vsId = id; }),
            ]])}
            {table(['R_eq (Ω)', 'I_pred (A)', 'ΣV (V)', 'P (W)'], [[
              num('Req', S.req, 'series.req', (n, v) => { n.series.req = v; }),
              num('Ipred', S.iPred, 'series.iPred', (n, v) => { n.series.iPred = v; }),
              num('ΣV', S.sumV, 'series.sumV', (n, v) => { n.series.sumV = v; }),
              num('P', S.p, 'series.p', (n, v) => { n.series.p = v; }),
            ]])}
          </>
        )}
        {tab === 'parallel' && (
          <>
            <p className="hint">{t('f20.nb.parallelLead')}</p>
            {table(['I_total', 'I_a', 'I_b', 'V'], [[
              pick('Itot', P.iTotId, amps, 'parallel.iTotId', (n, id) => { n.parallel.iTotId = id; }),
              pick('Ia', P.i1Id, amps, 'parallel.i1Id', (n, id) => { n.parallel.i1Id = id; }),
              pick('Ib', P.i2Id, amps, 'parallel.i2Id', (n, id) => { n.parallel.i2Id = id; }),
              pick('V', P.vId, volts, 'parallel.vId', (n, id) => { n.parallel.vId = id; }),
            ]])}
            {table(['R_eq (Ω)', 'I_a + I_b (A)', 'I_a pred (A)', 'I_b pred (A)'], [[
              num('Req', P.req, 'parallel.req', (n, v) => { n.parallel.req = v; }),
              num('ΣI', P.sumI, 'parallel.sumI', (n, v) => { n.parallel.sumI = v; }),
              num('Ia pred', P.i1Pred, 'parallel.i1Pred', (n, v) => { n.parallel.i1Pred = v; }),
              num('Ib pred', P.i2Pred, 'parallel.i2Pred', (n, v) => { n.parallel.i2Pred = v; }),
            ]])}
          </>
        )}
        {tab === 'mixed' && (
          <>
            <p className="hint">{t('f20.nb.mixedLead')}</p>
            {table(NET_IDS_F20.map((k) => k.toUpperCase()), [NET_IDS_F20.map((k) => pick(k.toUpperCase(), M.rIds[k], ohms, `mixed.rIds.${k}`, (n, id) => { n.mixed.rIds[k] = id; }))])}
            {table([t('f20.nb.reqTerminals'), t('f20.nb.r3In')], [[
              pick('Req', M.reqId, ohms, 'mixed.reqId', (n, id) => { n.mixed.reqId = id; }),
              pick('R3', M.r3InId, ohms, 'mixed.r3InId', (n, id) => { n.mixed.r3InId = id; }),
            ]])}
            {table(['I_total', 'I₇₈', 'V_s'], [[
              pick('Itot', M.iTotId, amps, 'mixed.iTotId', (n, id) => { n.mixed.iTotId = id; }),
              pick('I78', M.i78Id, amps, 'mixed.i78Id', (n, id) => { n.mixed.i78Id = id; }),
              pick('Vs', M.vsId, volts, 'mixed.vsId', (n, id) => { n.mixed.vsId = id; }),
            ]])}
            {table(['V₁', 'V₂₃₄', 'V₅', 'V₆₇₈'], [[
              pick('V1', M.v1Id, volts, 'mixed.v1Id', (n, id) => { n.mixed.v1Id = id; }),
              pick('V234', M.v234Id, volts, 'mixed.v234Id', (n, id) => { n.mixed.v234Id = id; }),
              pick('V5', M.v5Id, volts, 'mixed.v5Id', (n, id) => { n.mixed.v5Id = id; }),
              pick('V678', M.v678Id, volts, 'mixed.v678Id', (n, id) => { n.mixed.v678Id = id; }),
            ]])}
            {table(['R_eq pred (Ω)', 'I pred (A)', 'KCL (A)', 'KVL (V)'], [[
              num('Req pred', M.reqPred, 'mixed.reqPred', (n, v) => { n.mixed.reqPred = v; }),
              num('I pred', M.iPred, 'mixed.iPred', (n, v) => { n.mixed.iPred = v; }),
              num('KCL', M.kcl, 'mixed.kcl', (n, v) => { n.mixed.kcl = v; }),
              num('KVL', M.kvl, 'mixed.kvl', (n, v) => { n.mixed.kvl = v; }),
            ]])}
          </>
        )}
        {tab === 'fault' && (
          <>
            <p className="hint">{t('f20.nb.faultLead')}</p>
            {table([t('f20.nb.open') + ' I_total', 'I₇₈', 'V₆₇₈'], [[
              pick('Itot open', F.iTotId, amps, 'fault.iTotId', (n, id) => { n.fault.iTotId = id; }),
              pick('I78 open', F.i78Id, amps, 'fault.i78Id', (n, id) => { n.fault.i78Id = id; }),
              pick('V678 open', F.v678Id, volts, 'fault.v678Id', (n, id) => { n.fault.v678Id = id; }),
            ]])}
            {table([t('f20.nb.recovered') + ' I_total', 'I₇₈', 'R_eq abierta (Ω)'], [[
              pick('Itot rec', F.iTotRecId, amps, 'fault.iTotRecId', (n, id) => { n.fault.iTotRecId = id; }),
              pick('I78 rec', F.i78RecId, amps, 'fault.i78RecId', (n, id) => { n.fault.i78RecId = id; }),
              num('Req open', F.reqOpen, 'fault.reqOpen', (n, v) => { n.fault.reqOpen = v; }),
            ]])}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f20.nb.calcLead')}</p>
            {CALC_FIELDS_F20.map((k) => cell(`${t(`f20.nb.calc.${k}`)} (${CALC_UNIT_F20[k]})`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), CALC_WITH_U_F20.includes(k)))}
            <h3>{t('f20.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F20], ['mcq2', MCQ2_OPTIONS_F20]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f20.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f20-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f20.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F20.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f20.nb.instrument')}</th><th>{t('f20.nb.value')}</th><th>{t('f20.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f20.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f20.flag.${f}`)).join(', ')}</td>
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
