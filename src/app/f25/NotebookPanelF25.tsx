import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF25 } from './store';
import {
  CALC_FIELDS_F25, CALC_UNIT_F25, CALC_WITH_U_F25, CONDITIONS_F25, INSTRUMENTS_F25, MCQ1_OPTIONS_F25, MCQ2_OPTIONS_F25, MCQ3_OPTIONS_F25, QUESTIONS_F25,
  SETUP_FIELDS_F25, SETUP_UNIT_F25, type Entry, type F25Notebook,
} from '../../practices/practice-f25/notebook';
import type { F25World, ReadingF25 } from '../../simulation/f25-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'comp' | 'charge' | 'discharge' | 'square' | 'plates' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'comp', 'charge', 'discharge', 'square', 'plates', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF25) => Math.max(0, Math.min(8, Math.round(-Math.log10(r.resolution) + 0.01)));
const warnOf = (r: ReadingF25) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F25World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
const TARGET: Record<string, string> = { C: 'en C', R: 'en R', series: 'en serie', source: 'en la fuente', inner: 'caras internas', outer: 'caras externas' };
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (registro, canal, instante o nivel, puntas). */
const showOf = (r: ReadingF25) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.kind === 'trace') parts.push(`registro ${r.run} · ${(r.channel ?? '').toUpperCase()} · t = ${fmt(r.aux, 4)} s`);
  else if (r.kind === 'crossing') parts.push(`registro ${r.run} · ${(r.channel ?? '').toUpperCase()} · nivel ${fmt(r.aux, 2)} V`);
  else if (r.target) parts.push(TARGET[r.target] ?? r.target);
  return parts.join(' · ');
};

/**
 * Libreta digital de F25: cada dato bruto (resistencias y tensión del multímetro, cursores y cruces del osciloscopio,
 * separación del vernier, carga y tensión del electrómetro) se importa de una lectura con su id; τ, RC, Vpp, C, U, εr,
 * la condición (V fija o Q fija) y las incertidumbres los escribe el estudiante. La libreta no calcula.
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
  const gaps = kind('gap');
  const charges = kind('charge');
  const pots = kind('potential');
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
            <h3>{t('f25.nb.setup')}</h3>
            {SETUP_FIELDS_F25.map((k) => cell(`${t(`f25.nb.setupF.${k}`)} (${SETUP_UNIT_F25[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), [], false))}
          </>
        )}
        {tab === 'comp' && (
          <>
            <p className="hint">{t('f25.nb.compLead')}</p>
            {table([t('f25.nb.r1'), t('f25.nb.r2'), t('f25.nb.v0'), t('f25.nb.cNom')], [[
              pick('R1', nb.comp.r1Id, ohms, 'comp.r1Id', (n, id) => { n.comp.r1Id = id; }),
              pick('R2', nb.comp.r2Id, ohms, 'comp.r2Id', (n, id) => { n.comp.r2Id = id; }),
              pick('V0', nb.comp.v0Id, volts, 'comp.v0Id', (n, id) => { n.comp.v0Id = id; }),
              num('C nominal', nb.comp.cNom, 'comp.cNom', (n, v) => { n.comp.cNom = v; }),
            ]])}
          </>
        )}
        {tab === 'charge' && (
          <>
            <p className="hint">{t('f25.nb.chargeLead')}</p>
            {table(nb.charge.pIds.map((_, i) => `${t('f25.nb.point')} ${i + 1}`), [nb.charge.pIds.map((v, i) => pick(`p${i + 1}`, v, traces, `charge.pIds.${i}`, (n, id) => { n.charge.pIds[i] = id; }))])}
            {table([t('f25.nb.vInf'), t('f25.nb.cross63'), 'τ (s)'], [[
              pick('V∞', nb.charge.infId, traces, 'charge.infId', (n, id) => { n.charge.infId = id; }),
              pick('t63', nb.charge.crossId, crossings, 'charge.crossId', (n, id) => { n.charge.crossId = id; }),
              num('τ carga', nb.charge.tau, 'charge.tau', (n, v) => { n.charge.tau = v; }),
            ]])}
          </>
        )}
        {tab === 'discharge' && (
          <>
            <p className="hint">{t('f25.nb.dischargeLead')}</p>
            {table(['#', t('f25.nb.v0'), t('f25.nb.cross37'), 'R', 'τ (s)', 'RC (s)'], nb.dischargeRows.map((row, i) => [
              i + 1,
              pick(`V0 ${i + 1}`, row.v0Id, traces, `dischargeRows.${i}.v0Id`, (n, id) => { n.dischargeRows[i].v0Id = id; }),
              pick(`t37 ${i + 1}`, row.crossId, crossings, `dischargeRows.${i}.crossId`, (n, id) => { n.dischargeRows[i].crossId = id; }),
              pick(`R ${i + 1}`, row.rId, ohms, `dischargeRows.${i}.rId`, (n, id) => { n.dischargeRows[i].rId = id; }),
              num(`τ ${i + 1}`, row.tau, `dischargeRows.${i}.tau`, (n, v) => { n.dischargeRows[i].tau = v; }),
              num(`RC ${i + 1}`, row.rc, `dischargeRows.${i}.rc`, (n, v) => { n.dischargeRows[i].rc = v; }),
            ]))}
          </>
        )}
        {tab === 'square' && (
          <>
            <p className="hint">{t('f25.nb.squareLead')}</p>
            {table([t('f25.nb.hi'), t('f25.nb.lo'), t('f25.nb.cross0'), 'Vpp (V)', 'τ (s)'], [[
              pick('alta', nb.square.hiId, traces, 'square.hiId', (n, id) => { n.square.hiId = id; }),
              pick('baja', nb.square.loId, traces, 'square.loId', (n, id) => { n.square.loId = id; }),
              pick('cruce', nb.square.crossId, crossings, 'square.crossId', (n, id) => { n.square.crossId = id; }),
              num('Vpp', nb.square.vpp, 'square.vpp', (n, v) => { n.square.vpp = v; }),
              num('τ cuadrada', nb.square.tau, 'square.tau', (n, v) => { n.square.tau = v; }),
            ]])}
          </>
        )}
        {tab === 'plates' && (
          <>
            <p className="hint">{t('f25.nb.platesLead')}</p>
            {table(['#', 'd', 'Q', 'V', t('f25.nb.cond'), 'C (pF)', 'U (nJ)'], nb.plateRows.map((row, i) => [
              t(`f25.nb.plateRow.${i}`),
              pick(`d ${i + 1}`, row.gapId, gaps, `plateRows.${i}.gapId`, (n, id) => { n.plateRows[i].gapId = id; }),
              pick(`Q ${i + 1}`, row.qId, charges, `plateRows.${i}.qId`, (n, id) => { n.plateRows[i].qId = id; }),
              pick(`V ${i + 1}`, row.vId, pots, `plateRows.${i}.vId`, (n, id) => { n.plateRows[i].vId = id; }),
              <select key="cond" aria-label={`${t('f25.nb.cond')} ${i + 1}`} value={row.cond} onChange={(e) => setNb((n) => { n.plateRows[i].cond = e.target.value; }, `plateRows.${i}.cond`, row.cond, e.target.value)}>
                <option value="">{t('nb.choose')}</option>
                {CONDITIONS_F25.map((c) => <option key={c} value={c}>{t(`f25.nb.condOpt.${c}`)}</option>)}
              </select>,
              num(`C ${i + 1}`, row.C, `plateRows.${i}.C`, (n, v) => { n.plateRows[i].C = v; }),
              num(`U ${i + 1}`, row.U, `plateRows.${i}.U`, (n, v) => { n.plateRows[i].U = v; }),
            ]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f25.nb.calcLead')}</p>
            {CALC_FIELDS_F25.map((k) => cell(`${t(`f25.nb.calc.${k}`)}${CALC_UNIT_F25[k] ? ` (${CALC_UNIT_F25[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F25.includes(k)))}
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
