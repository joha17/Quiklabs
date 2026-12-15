import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF17 } from './store';
import {
  CALC_FIELDS_F17, CALC_UNIT_F17, CALC_WITH_U_F17, INSTRUMENTS_F17, MCQ_KEYS_F17, MCQ_OPTIONS_F17, QUESTIONS_F17, SENSES_F17, SETUP_FIELDS_F17, SETUP_UNIT_F17,
  type Entry, type F17Notebook,
} from '../../practices/practice-f17/notebook';
import type { F17World, ReadingF17 } from '../../simulation/f17-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'coulomb' | 'superposition' | 'map' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'coulomb', 'superposition', 'map', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF17) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF17) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F17World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (conductor, eje, punto del tablero o del papel). */
const showOf = (r: ReadingF17) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.kind === 'charge') parts.push(r.target === 'A' ? 'esfera A' : r.target === 'B' ? 'esfera B' : r.target === 'probe' ? 'carga de prueba' : `fuente ${r.target}`);
  else if (r.kind === 'probeForce') parts.push(`F${r.target} en (${fmt(r.px, 1)}; ${fmt(r.py, 1)}) · ${r.setup?.sources ?? ''}`);
  else if (r.kind === 'potential' || r.kind === 'voltage') parts.push(`(${fmt(r.px, 1)}; ${fmt(r.py, 1)})`);
  else if (r.kind === 'gap') parts.push('calibre');
  return parts.join(' · ');
};

/**
 * Libreta digital de F17: cada dato bruto (cargas, posiciones de la regla, fuerzas, componentes de la sonda, potencial
 * y tensiones del papel) se importa de una lectura con su id; 1/r², |F|, el sentido, la fuerza neta, ke, n, E y las
 * incertidumbres los escribe el estudiante. La libreta no calcula.
 */
export function NotebookPanelF17() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF17((s) => s.notebook);
  const setNb = useF17((s) => s.setNotebook);
  const toggle = useF17((s) => s.toggleNotebook);
  const savedAt = useF17((s) => s.savedAt);
  useF17((s) => s.version);
  const rt = useF17((s) => s.runtime);
  const attemptId = useF17((s) => s.attemptId);
  const wanted = useF17((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF17) => boolean) => all.filter(pred);
  const label = (r: ReadingF17) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F17Notebook, patch: Partial<Entry>) => void, opts: ReadingF17[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f17.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f17.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F17Notebook, v: string) => void, area = true) => {
    const idf = `f17-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f17.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF17[], path: string, set: (n: F17Notebook, id: string | null) => void, show: (r: ReadingF17) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F17Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF17['kind']) => of((r) => r.kind === k);
  const charges = kind('charge');
  const positions = of((r) => r.kind === 'ruler' || r.kind === 'gap');
  const forces = kind('force');
  const probes = kind('probeForce');
  const potentials = kind('potential');
  const voltages = kind('voltage');
  const supplies = kind('supply');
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f17-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f17.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f17.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f17.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f17.nb.instrument')}</th><th>{t('f17.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f17.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F17.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f17.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f17.nb.inst.${k}`)} ${t('f17.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f17.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f17.nb.inst.${k}`)} ${t('f17.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f17.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f17.nb.setup')}</h3>
            {SETUP_FIELDS_F17.map((k) => cell(`${t(`f17.nb.setupF.${k}`)} (${SETUP_UNIT_F17[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), [], false))}
          </>
        )}
        {tab === 'coulomb' && (
          <>
            <p className="hint">{t('f17.nb.coulombLead')}</p>
            {table(['q₁', 'q₂'], [[
              pick('q1', nb.charges.q1Id, charges, 'charges.q1Id', (n, id) => { n.charges.q1Id = id; }),
              pick('q2', nb.charges.q2Id, charges, 'charges.q2Id', (n, id) => { n.charges.q2Id = id; }),
            ]])}
            {table(['#', t('f17.nb.r'), t('f17.nb.F'), '1/r² (1/m²)', '|F| (N)'], nb.coulombRows.map((row, i) => [
              i + 1,
              pick(`r ${i + 1}`, row.rId, positions, `coulombRows.${i}.rId`, (n, id) => { n.coulombRows[i].rId = id; }),
              pick(`F ${i + 1}`, row.fId, forces, `coulombRows.${i}.fId`, (n, id) => { n.coulombRows[i].fId = id; }),
              num(`1/r² ${i + 1}`, row.invR2, `coulombRows.${i}.invR2`, (n, v) => { n.coulombRows[i].invR2 = v; }),
              num(`|F| ${i + 1}`, row.fAbs, `coulombRows.${i}.fAbs`, (n, v) => { n.coulombRows[i].fAbs = v; }),
            ]))}
            <h3>{t('f17.nb.repeats')}</h3>
            {table(nb.repeatIds.map((_, i) => `F ${i + 1}`), [nb.repeatIds.map((id, i) => pick(`rep ${i + 1}`, id, forces, `repeatIds.${i}`, (n, v) => { n.repeatIds[i] = v; }))])}
            <fieldset className="field">
              <legend>{t('f17.nb.sense')}</legend>
              {SENSES_F17.map((m) => (
                <label key={m} style={{ display: 'block' }}>
                  <input type="radio" name="f17-sense" value={m} checked={nb.sense === m} onChange={() => setNb((n) => { n.sense = m; }, 'sense', nb.sense, m)} /> {t(`f17.nb.senseOpt.${m}`)}
                </label>
              ))}
            </fieldset>
          </>
        )}
        {tab === 'superposition' && (
          <>
            <p className="hint">{t('f17.nb.supLead')}</p>
            {table(['', 'Fx', 'Fy'], [
              [t('f17.nb.two'), pick('two fx', nb.sup.two.fxId, probes, 'sup.two.fxId', (n, id) => { n.sup.two.fxId = id; }), pick('two fy', nb.sup.two.fyId, probes, 'sup.two.fyId', (n, id) => { n.sup.two.fyId = id; })],
              [t('f17.nb.three'), pick('three fx', nb.sup.three.fxId, probes, 'sup.three.fxId', (n, id) => { n.sup.three.fxId = id; }), pick('three fy', nb.sup.three.fyId, probes, 'sup.three.fyId', (n, id) => { n.sup.three.fyId = id; })],
            ])}
            {table([t('f17.nb.qTest'), t('f17.nb.potential')], [[
              pick('qt', nb.sup.qId, charges, 'sup.qId', (n, id) => { n.sup.qId = id; }),
              pick('V', nb.sup.vId, potentials, 'sup.vId', (n, id) => { n.sup.vId = id; }),
            ]])}
            {table(['|F| neta (N)', 'F₃x (N)', 'F₃y (N)'], [[
              num('F3', nb.sup.F3, 'sup.F3', (n, v) => { n.sup.F3 = v; }),
              num('fc3x', nb.sup.fc3x, 'sup.fc3x', (n, v) => { n.sup.fc3x = v; }),
              num('fc3y', nb.sup.fc3y, 'sup.fc3y', (n, v) => { n.sup.fc3y = v; }),
            ]])}
          </>
        )}
        {tab === 'map' && (
          <>
            <p className="hint">{t('f17.nb.mapLead')}</p>
            {table([t('f17.nb.source')], [[pick('fuente', nb.map.sourceId, supplies, 'map.sourceId', (n, id) => { n.map.sourceId = id; })]])}
            {table(['#', t('f17.nb.point')], nb.map.vIds.map((id, i) => [i + 1, pick(`V ${i + 1}`, id, voltages, `map.vIds.${i}`, (n, v) => { n.map.vIds[i] = v; })]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f17.nb.calcLead')}</p>
            {CALC_FIELDS_F17.map((k) => cell(`${t(`f17.nb.calc.${k}`)}${CALC_UNIT_F17[k] ? ` (${CALC_UNIT_F17[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F17.includes(k)))}
            <h3>{t('f17.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {MCQ_KEYS_F17.map((key) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f17.nb.${key}`)}</legend>
                {MCQ_OPTIONS_F17[key].map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f17-${key}`} value={m} checked={nb.mcq[key] === m} onChange={() => setNb((n) => { n.mcq[key] = m; }, `mcq.${key}`, nb.mcq[key], m)} /> {t(`f17.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F17.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f17.nb.instrument')}</th><th>{t('f17.nb.value')}</th><th>{t('f17.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f17.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f17.flag.${f}`)).join(', ')}</td>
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
