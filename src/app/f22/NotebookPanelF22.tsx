import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF22 } from './store';
import {
  CALC_FIELDS_F22, CALC_UNIT_F22, CALC_WITH_U_F22, INSTRUMENTS_F22, MCQ1_OPTIONS_F22, MCQ2_OPTIONS_F22, QUESTIONS_F22, SETUP_FIELDS_F22,
  SETUP_UNIT_F22, type Entry, type F22Notebook,
} from '../../practices/practice-f22/notebook';
import type { F22World, ReadingF22 } from '../../simulation/f22-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'calib' | 'current' | 'length' | 'field' | 'rod' | 'loop' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'calib', 'current', 'length', 'field', 'rod', 'loop', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF22) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF22) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F22World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
/** Lo que muestra una lectura en las listas: el valor con el montaje que lo define (placa, imanes, pieza, ángulo). */
const showOf = (r: ReadingF22) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  const su = r.setup;
  if (r.kind === 'mass' || r.kind === 'current') parts.push(su.plate ? `placa ${su.plateCm} cm · ${su.n} imanes` : su.mount ? (su.mount === 'rod' ? 'varilla' : 'espira') : 'sin carga');
  else if (r.kind === 'field') parts.push(su.probeAt === 'gap' ? `balanza · ${su.n} imanes` : su.probeAt === 'em' ? 'electroimán' : 'en reposo');
  else if (r.kind === 'force' || r.kind === 'torque' || r.kind === 'angle') parts.push(`${su.mount === 'loop' ? 'espira' : su.mount === 'rod' ? 'varilla' : '—'}`);
  else if (r.kind === 'length' && su.plate) parts.push(`placa ${su.plate}`);
  return parts.join(' · ');
};

/**
 * Libreta digital de F22: cada dato bruto (corriente, lectura de la balanza, largo de la placa, campo, ángulo, fuerza y
 * torque) se importa de una lectura con su id; F = Δm·g, L, sen θ, las predicciones, las pendientes y las
 * incertidumbres las escribe el estudiante. La libreta no calcula.
 */
export function NotebookPanelF22() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF22((s) => s.notebook);
  const setNb = useF22((s) => s.setNotebook);
  const toggle = useF22((s) => s.toggleNotebook);
  const savedAt = useF22((s) => s.savedAt);
  useF22((s) => s.version);
  const rt = useF22((s) => s.runtime);
  const attemptId = useF22((s) => s.attemptId);
  const wanted = useF22((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF22) => boolean) => all.filter(pred);
  const label = (r: ReadingF22) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F22Notebook, patch: Partial<Entry>) => void, opts: ReadingF22[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f22.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f22.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F22Notebook, v: string) => void, area = true) => {
    const idf = `f22-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f22.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF22[], path: string, set: (n: F22Notebook, id: string | null) => void, show: (r: ReadingF22) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F22Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF22['kind']) => of((r) => r.kind === k);
  const currents = kind('current');
  const masses = kind('mass');
  const fields = kind('field');
  const lengths = kind('length');
  const angles = kind('angle');
  const forces = kind('force');
  const torques = kind('torque');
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f22-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f22.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f22.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f22.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f22.nb.instrument')}</th><th>{t('f22.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f22.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F22.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f22.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f22.nb.inst.${k}`)} ${t('f22.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f22.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f22.nb.inst.${k}`)} ${t('f22.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f22.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f22.nb.setup')}</h3>
            {SETUP_FIELDS_F22.map((k) => cell(`${t(`f22.nb.setupF.${k}`)} (${SETUP_UNIT_F22[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), [], false))}
          </>
        )}
        {tab === 'calib' && (
          <>
            <p className="hint">{t('f22.nb.calibLead')}</p>
            {table([t('f22.nb.bGap'), t('f22.nb.plateL')], [[
              pick('B', nb.calib.bId, fields, 'calib.bId', (n, id) => { n.calib.bId = id; }),
              pick('L', nb.calib.lId, lengths, 'calib.lId', (n, id) => { n.calib.lId = id; }),
            ]])}
          </>
        )}
        {tab === 'current' && (
          <>
            <p className="hint">{t('f22.nb.currentLead')}</p>
            {table(['#', 'I (A)', t('f22.nb.balance'), 'F (N)'], nb.currentRows.map((row, i) => [
              i + 1,
              pick(`I ${i + 1}`, row.iId, currents, `currentRows.${i}.iId`, (n, id) => { n.currentRows[i].iId = id; }),
              pick(`m ${i + 1}`, row.mId, masses, `currentRows.${i}.mId`, (n, id) => { n.currentRows[i].mId = id; }),
              num(`F ${i + 1}`, row.F, `currentRows.${i}.F`, (n, v) => { n.currentRows[i].F = v; }),
            ]))}
          </>
        )}
        {tab === 'length' && (
          <>
            <p className="hint">{t('f22.nb.lengthLead')}</p>
            {table(['#', t('f22.nb.plateL'), 'I (A)', t('f22.nb.balance'), 'L (m)', 'F (N)'], nb.lengthRows.map((row, i) => [
              i + 1,
              pick(`L ${i + 1}`, row.lId, lengths, `lengthRows.${i}.lId`, (n, id) => { n.lengthRows[i].lId = id; }),
              pick(`I ${i + 1}`, row.iId, currents, `lengthRows.${i}.iId`, (n, id) => { n.lengthRows[i].iId = id; }),
              pick(`m ${i + 1}`, row.mId, masses, `lengthRows.${i}.mId`, (n, id) => { n.lengthRows[i].mId = id; }),
              num(`Lm ${i + 1}`, row.L, `lengthRows.${i}.L`, (n, v) => { n.lengthRows[i].L = v; }),
              num(`F ${i + 1}`, row.F, `lengthRows.${i}.F`, (n, v) => { n.lengthRows[i].F = v; }),
            ]))}
          </>
        )}
        {tab === 'field' && (
          <>
            <p className="hint">{t('f22.nb.fieldLead')}</p>
            {table(['#', 'B (T)', 'I (A)', t('f22.nb.balance'), 'F (N)'], nb.fieldRows.map((row, i) => [
              i + 1,
              pick(`B ${i + 1}`, row.bId, fields, `fieldRows.${i}.bId`, (n, id) => { n.fieldRows[i].bId = id; }),
              pick(`I ${i + 1}`, row.iId, currents, `fieldRows.${i}.iId`, (n, id) => { n.fieldRows[i].iId = id; }),
              pick(`m ${i + 1}`, row.mId, masses, `fieldRows.${i}.mId`, (n, id) => { n.fieldRows[i].mId = id; }),
              num(`F ${i + 1}`, row.F, `fieldRows.${i}.F`, (n, v) => { n.fieldRows[i].F = v; }),
            ]))}
          </>
        )}
        {tab === 'rod' && (
          <>
            <p className="hint">{t('f22.nb.rodLead')}</p>
            {table([t('f22.nb.bEm')], [[pick('Brod', nb.rodB, fields, 'rodB', (n, id) => { n.rodB = id; })]])}
            {table(['#', 'θ (°)', 'I (A)', 'F (N)', 'sen θ', t('f22.nb.fPred')], nb.angleRows.map((row, i) => [
              i + 1,
              pick(`θ ${i + 1}`, row.aId, angles, `angleRows.${i}.aId`, (n, id) => { n.angleRows[i].aId = id; }),
              pick(`I ${i + 1}`, row.iId, currents, `angleRows.${i}.iId`, (n, id) => { n.angleRows[i].iId = id; }),
              pick(`F ${i + 1}`, row.fId, forces, `angleRows.${i}.fId`, (n, id) => { n.angleRows[i].fId = id; }),
              num(`sen ${i + 1}`, row.sin, `angleRows.${i}.sin`, (n, v) => { n.angleRows[i].sin = v; }),
              num(`Fp ${i + 1}`, row.Fpred, `angleRows.${i}.Fpred`, (n, v) => { n.angleRows[i].Fpred = v; }),
            ]))}
          </>
        )}
        {tab === 'loop' && (
          <>
            <p className="hint">{t('f22.nb.loopLead')}</p>
            {table([t('f22.nb.bEm')], [[pick('Bloop', nb.loopB, fields, 'loopB', (n, id) => { n.loopB = id; })]])}
            {table(['#', 'θ (°)', 'I (A)', 'τ (N·m)', 'sen θ', t('f22.nb.tPred')], nb.torqueRows.map((row, i) => [
              i + 1,
              pick(`θ ${i + 1}`, row.aId, angles, `torqueRows.${i}.aId`, (n, id) => { n.torqueRows[i].aId = id; }),
              pick(`I ${i + 1}`, row.iId, currents, `torqueRows.${i}.iId`, (n, id) => { n.torqueRows[i].iId = id; }),
              pick(`τ ${i + 1}`, row.tId, torques, `torqueRows.${i}.tId`, (n, id) => { n.torqueRows[i].tId = id; }),
              num(`sen ${i + 1}`, row.sin, `torqueRows.${i}.sin`, (n, v) => { n.torqueRows[i].sin = v; }),
              num(`τp ${i + 1}`, row.tPred, `torqueRows.${i}.tPred`, (n, v) => { n.torqueRows[i].tPred = v; }),
            ]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f22.nb.calcLead')}</p>
            {CALC_FIELDS_F22.map((k) => cell(`${t(`f22.nb.calc.${k}`)}${CALC_UNIT_F22[k] ? ` (${CALC_UNIT_F22[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F22.includes(k)))}
            <h3>{t('f22.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F22], ['mcq2', MCQ2_OPTIONS_F22]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f22.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f22-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f22.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F22.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f22.nb.instrument')}</th><th>{t('f22.nb.value')}</th><th>{t('f22.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f22.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f22.flag.${f}`)).join(', ')}</td>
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
