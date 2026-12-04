import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF13 } from './store';
import {
  CALC_FIELDS_F13, CALC_UNIT_F13, INSTRUMENTS_F13, MCQ_OPTIONS_F13, QUESTIONS_F13, SETUP_FIELDS_F13, SETUP_SOURCE_F13, SETUP_UNIT_F13, type Entry, type F13Notebook,
} from '../../practices/practice-f13/notebook';
import type { F13World, ReadingF13 } from '../../simulation/f13-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'spring' | 'osc' | 'pendulum' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'spring', 'osc', 'pendulum', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF13) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF13) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F13World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
/** Lo que muestra una lectura en las listas: el valor con su montaje (carga, registro, cresta, longitud). */
const showOf = (r: ReadingF13) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.kind === 'crest') parts.push(`registro ${r.run} · cresta ${r.index}`);
  else if (r.target) parts.push(r.target);
  if (r.kind === 'distance' || r.kind === 'crest') parts.push(`${r.disks ?? 0} discos${r.vane ? ' + aleta' : ''}`);
  if ((r.kind === 'period' || r.kind === 'angle' || r.kind === 'length') && typeof r.L === 'number') parts.push(`L ${fmt(r.L * 100, 1)} cm`);
  return parts.join(' · ');
};

/**
 * Libreta digital de F13: cada dato bruto (masas de la balanza, distancias de equilibrio del detector, crestas del
 * registro, marcas de la regla, ángulo del transportador y periodo de la fotopuerta) se importa de una lectura con su
 * id; masas colgadas, N, T, A, ω, φ, L, T predicho, k, g y las incertidumbres los escribe el estudiante. La libreta no
 * calcula.
 */
export function NotebookPanelF13() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF13((s) => s.notebook);
  const setNb = useF13((s) => s.setNotebook);
  const toggle = useF13((s) => s.toggleNotebook);
  const savedAt = useF13((s) => s.savedAt);
  useF13((s) => s.version);
  const rt = useF13((s) => s.runtime);
  const attemptId = useF13((s) => s.attemptId);
  const wanted = useF13((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF13) => boolean) => all.filter(pred);
  const label = (r: ReadingF13) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F13Notebook, patch: Partial<Entry>) => void, opts: ReadingF13[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f13.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f13.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F13Notebook, v: string) => void, area = true) => {
    const idf = `f13-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f13.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF13[], path: string, set: (n: F13Notebook, id: string | null) => void, show: (r: ReadingF13) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F13Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const src = (kind: string, pred: (t: string) => boolean) => of((r) => r.kind === kind && !!r.target && pred(r.target));
  const setupOpts = Object.fromEntries(SETUP_FIELDS_F13.map((k) => [k, src(SETUP_SOURCE_F13[k].kind, (x) => x === SETUP_SOURCE_F13[k].target)])) as Record<(typeof SETUP_FIELDS_F13)[number], ReadingF13[]>;
  const eqs = of((r) => r.kind === 'distance' && r.target === 'eq');
  const crests = of((r) => r.kind === 'crest');
  const tops = of((r) => r.kind === 'length' && r.target === 'top');
  const bots = of((r) => r.kind === 'length' && r.target === 'bottom');
  const angles = of((r) => r.kind === 'angle');
  const periods = of((r) => r.kind === 'period');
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f13-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f13.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f13.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f13.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f13.nb.instrument')}</th><th>{t('f13.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f13.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F13.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f13.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f13.nb.inst.${k}`)} ${t('f13.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f13.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f13.nb.inst.${k}`)} ${t('f13.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f13.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f13.nb.setup')}</h3>
            {SETUP_FIELDS_F13.map((k) => cell(`${t(`f13.nb.setupF.${k}`)} (${SETUP_UNIT_F13[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), setupOpts[k], false))}
          </>
        )}
        {tab === 'spring' && (
          <>
            <p className="hint">{t('f13.nb.staticLead')}</p>
            {table(['#', t('f13.nb.eq'), 'm (kg)'], nb.staticRows.map((row, i) => [
              i + 1,
              pick(`eq ${i + 1}`, row.eqId, eqs, `staticRows.${i}.eqId`, (n, id) => { n.staticRows[i].eqId = id; }),
              num(`m ${i + 1}`, row.m, `staticRows.${i}.m`, (n, v) => { n.staticRows[i].m = v; }),
            ]))}
            <p className="hint">{t('f13.nb.dynLead')}</p>
            {table(['#', t('f13.nb.crestA'), t('f13.nb.crestB'), 'm (kg)', 'N', 'T (s)'], nb.dynRows.map((row, i) => [
              i + 1,
              pick(`A ${i + 1}`, row.aId, crests, `dynRows.${i}.aId`, (n, id) => { n.dynRows[i].aId = id; }),
              pick(`B ${i + 1}`, row.bId, crests, `dynRows.${i}.bId`, (n, id) => { n.dynRows[i].bId = id; }),
              ...(['m', 'N', 'T'] as const).map((f) => num(`${f} ${i + 1}`, row[f], `dynRows.${i}.${f}`, (n, v) => { n.dynRows[i][f] = v; })),
            ]))}
          </>
        )}
        {tab === 'osc' && (
          <>
            <p className="hint">{t('f13.nb.oscLead')}</p>
            {table([t('f13.nb.eq'), t('f13.nb.crest1'), t('f13.nb.crest2')], [[
              pick('eq', nb.osc.eqId, eqs, 'osc.eqId', (n, id) => { n.osc.eqId = id; }),
              pick('c1', nb.osc.c1Id, crests, 'osc.c1Id', (n, id) => { n.osc.c1Id = id; }),
              pick('c2', nb.osc.c2Id, crests, 'osc.c2Id', (n, id) => { n.osc.c2Id = id; }),
            ]])}
            {table(['A (m)', 'ω (rad/s)', 'φ (rad)', t('f13.nb.decay')], [(['A', 'omega', 'phi', 'decay'] as const).map((f) => num(f, nb.osc[f], `osc.${f}`, (n, v) => { n.osc[f] = v; }))])}
          </>
        )}
        {tab === 'pendulum' && (
          <>
            <p className="hint">{t('f13.nb.pendLead')}</p>
            {table(['#', t('f13.nb.top'), t('f13.nb.bottom'), t('f13.nb.angle'), 'T (s)', 'L (m)', t('f13.nb.Tpred')], nb.pendRows.map((row, i) => [
              i + 1,
              pick(`top ${i + 1}`, row.topId, tops, `pendRows.${i}.topId`, (n, id) => { n.pendRows[i].topId = id; }),
              pick(`bot ${i + 1}`, row.botId, bots, `pendRows.${i}.botId`, (n, id) => { n.pendRows[i].botId = id; }),
              pick(`ang ${i + 1}`, row.angleId, angles, `pendRows.${i}.angleId`, (n, id) => { n.pendRows[i].angleId = id; }),
              pick(`T ${i + 1}`, row.periodId, periods, `pendRows.${i}.periodId`, (n, id) => { n.pendRows[i].periodId = id; }),
              ...(['L', 'Tpred'] as const).map((f) => num(`${f} ${i + 1}`, row[f], `pendRows.${i}.${f}`, (n, v) => { n.pendRows[i][f] = v; })),
            ]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f13.nb.calcLead')}</p>
            {CALC_FIELDS_F13.map((k) => cell(`${t(`f13.nb.calc.${k}`)}${CALC_UNIT_F13[k] ? ` (${CALC_UNIT_F13[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], k !== 'ratio'))}
            <h3>{t('f13.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            <fieldset className="field">
              <legend>{t('f13.nb.mcq')}</legend>
              {MCQ_OPTIONS_F13.map((m) => (
                <label key={m} style={{ display: 'block' }}>
                  <input type="radio" name="f13-mcq" value={m} checked={nb.mcq === m} onChange={() => setNb((n) => { n.mcq = m; }, 'mcq', nb.mcq, m)} /> {t(`f13.nb.mcqOpt.${m}`)}
                </label>
              ))}
            </fieldset>
            {QUESTIONS_F13.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f13.nb.instrument')}</th><th>{t('f13.nb.value')}</th><th>{t('f13.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f13.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f13.flag.${f}`)).join(', ')}</td>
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
