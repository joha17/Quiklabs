import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF14 } from './store';
import {
  CALC_FIELDS_F14, CALC_UNIT_F14, CALC_WITH_U_F14, CLASSES_F14, INSTRUMENTS_F14, MCQ_OPTIONS_F14, QUESTIONS_F14, SETUP_FIELDS_F14, SETUP_UNIT_F14, type Entry,
  type F14Notebook,
} from '../../practices/practice-f14/notebook';
import type { F14World, ReadingF14 } from '../../simulation/f14-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'static' | 'free' | 'damped' | 'forced' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'static', 'free', 'damped', 'forced', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF14) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF14) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F14World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
/** Lo que muestra una lectura en las listas: el valor con su montaje (registro, cresta, agarre, dial, frecuencia). */
const showOf = (r: ReadingF14) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.kind === 'peak') parts.push(`registro ${r.run} · cresta ${r.index} · t ${fmt(r.aux, 2)} s`);
  else if (r.kind === 'speed') parts.push(`registro ${r.run} · cruce ${r.index}`);
  else if (r.kind === 'settle') parts.push(`registro ${r.run}`);
  else if (r.kind === 'steady') parts.push(`registro ${r.run} · ${fmt(r.freq, 2)} Hz · ${fmt(r.phase, 1)}°`);
  else if ((r.kind === 'position' || r.kind === 'force') && typeof r.hold === 'number') parts.push(`agarre ${r.hold}`);
  if ((r.kind === 'peak' || r.kind === 'settle' || r.kind === 'steady') && r.damper && typeof r.dial === 'number') parts.push(`b ${fmt(r.dial, 1)}`);
  return parts.join(' · ');
};

/**
 * Libreta digital de F14: cada dato bruto (posición y fuerza de cada agarre, crestas y velocidad del registro, lectura
 * del dial, asentamiento y respuesta estacionaria) se importa de una lectura con su id; masa, radio de la excéntrica,
 * F₀, N, T, energías, clase de régimen, ω, X predicha, k, f₀, b, ζ y las incertidumbres los escribe el estudiante. La
 * libreta no calcula.
 */
export function NotebookPanelF14() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF14((s) => s.notebook);
  const setNb = useF14((s) => s.setNotebook);
  const toggle = useF14((s) => s.toggleNotebook);
  const savedAt = useF14((s) => s.savedAt);
  useF14((s) => s.version);
  const rt = useF14((s) => s.runtime);
  const attemptId = useF14((s) => s.attemptId);
  const wanted = useF14((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF14) => boolean) => all.filter(pred);
  const label = (r: ReadingF14) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F14Notebook, patch: Partial<Entry>) => void, opts: ReadingF14[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f14.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f14.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F14Notebook, v: string) => void, area = true) => {
    const idf = `f14-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f14.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF14[], path: string, set: (n: F14Notebook, id: string | null) => void, show: (r: ReadingF14) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F14Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF14['kind']) => of((r) => r.kind === k);
  const positions = kind('position');
  const forces = kind('force');
  const peaks = kind('peak');
  const speeds = kind('speed');
  const dials = kind('dial');
  const settles = kind('settle');
  const steadies = kind('steady');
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f14-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f14.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f14.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f14.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f14.nb.instrument')}</th><th>{t('f14.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f14.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F14.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f14.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f14.nb.inst.${k}`)} ${t('f14.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f14.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f14.nb.inst.${k}`)} ${t('f14.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f14.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f14.nb.setup')}</h3>
            {SETUP_FIELDS_F14.map((k) => cell(`${t(`f14.nb.setupF.${k}`)} (${SETUP_UNIT_F14[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), [], false))}
          </>
        )}
        {tab === 'static' && (
          <>
            <p className="hint">{t('f14.nb.staticLead')}</p>
            {table(['#', t('f14.nb.pos'), t('f14.nb.force')], nb.kRows.map((row, i) => [
              i + 1,
              pick(`x ${i + 1}`, row.posId, positions, `kRows.${i}.posId`, (n, id) => { n.kRows[i].posId = id; }),
              pick(`F ${i + 1}`, row.forceId, forces, `kRows.${i}.forceId`, (n, id) => { n.kRows[i].forceId = id; }),
            ]))}
          </>
        )}
        {tab === 'free' && (
          <>
            <p className="hint">{t('f14.nb.freeLead')}</p>
            {table([t('f14.nb.crestA'), t('f14.nb.crestB'), t('f14.nb.speed')], [[
              pick('A', nb.free.aId, peaks, 'free.aId', (n, id) => { n.free.aId = id; }),
              pick('B', nb.free.bId, peaks, 'free.bId', (n, id) => { n.free.bId = id; }),
              pick('v', nb.free.vId, speeds, 'free.vId', (n, id) => { n.free.vId = id; }),
            ]])}
            {table(['N', 'T (s)', 'U (J)', 'K (J)'], [(['N', 'T', 'U', 'K'] as const).map((f) => num(f, nb.free[f], `free.${f}`, (n, v) => { n.free[f] = v; }))])}
          </>
        )}
        {tab === 'damped' && (
          <>
            <p className="hint">{t('f14.nb.dampedLead')}</p>
            {table([t('f14.nb.crestA'), t('f14.nb.crestB')], [[
              pick('dA', nb.damped.aId, peaks, 'damped.aId', (n, id) => { n.damped.aId = id; }),
              pick('dB', nb.damped.bId, peaks, 'damped.bId', (n, id) => { n.damped.bId = id; }),
            ]])}
            <p className="hint">{t('f14.nb.regLead')}</p>
            {table(['#', t('f14.nb.dial'), t('f14.nb.settle'), t('f14.nb.cls')], nb.regRows.map((row, i) => [
              i + 1,
              pick(`dial ${i + 1}`, row.dialId, dials, `regRows.${i}.dialId`, (n, id) => { n.regRows[i].dialId = id; }),
              pick(`settle ${i + 1}`, row.settleId, settles, `regRows.${i}.settleId`, (n, id) => { n.regRows[i].settleId = id; }),
              <select key="cls" aria-label={`${t('f14.nb.cls')} ${i + 1}`} value={row.cls} onChange={(e) => setNb((n) => { n.regRows[i].cls = e.target.value; }, `regRows.${i}.cls`, row.cls, e.target.value)}>
                <option value="">{t('nb.choose')}</option>
                {CLASSES_F14.map((c) => <option key={c} value={c}>{t(`f14.nb.class.${c}`)}</option>)}
              </select>,
            ]))}
          </>
        )}
        {tab === 'forced' && (
          <>
            <p className="hint">{t('f14.nb.forcedLead')}</p>
            {table(['#', t('f14.nb.steady'), 'ω (rad/s)', t('f14.nb.Xpred')], nb.forcedRows.map((row, i) => [
              i + 1,
              pick(`X ${i + 1}`, row.steadyId, steadies, `forcedRows.${i}.steadyId`, (n, id) => { n.forcedRows[i].steadyId = id; }),
              num(`ω ${i + 1}`, row.omega, `forcedRows.${i}.omega`, (n, v) => { n.forcedRows[i].omega = v; }),
              num(`Xpred ${i + 1}`, row.Xpred, `forcedRows.${i}.Xpred`, (n, v) => { n.forcedRows[i].Xpred = v; }),
            ]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f14.nb.calcLead')}</p>
            {CALC_FIELDS_F14.map((k) => cell(`${t(`f14.nb.calc.${k}`)}${CALC_UNIT_F14[k] ? ` (${CALC_UNIT_F14[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F14.includes(k)))}
            <h3>{t('f14.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            <fieldset className="field">
              <legend>{t('f14.nb.mcq')}</legend>
              {MCQ_OPTIONS_F14.map((m) => (
                <label key={m} style={{ display: 'block' }}>
                  <input type="radio" name="f14-mcq" value={m} checked={nb.mcq === m} onChange={() => setNb((n) => { n.mcq = m; }, 'mcq', nb.mcq, m)} /> {t(`f14.nb.mcqOpt.${m}`)}
                </label>
              ))}
            </fieldset>
            {QUESTIONS_F14.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f14.nb.instrument')}</th><th>{t('f14.nb.value')}</th><th>{t('f14.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f14.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f14.flag.${f}`)).join(', ')}</td>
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
