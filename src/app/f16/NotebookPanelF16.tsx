import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF16 } from './store';
import {
  BARS_F16, CALC_FIELDS_F16, CALC_UNIT_F16, CALC_WITH_U_F16, INSTRUMENTS_F16, MCQ1_OPTIONS_F16, MCQ2_OPTIONS_F16, MCQ3_OPTIONS_F16, METALS_F16, QUESTIONS_F16,
  SETUP_FIELDS_F16, SETUP_UNIT_F16, type Entry, type F16Notebook,
} from '../../practices/practice-f16/notebook';
import type { F16World, ReadingF16 } from '../../simulation/f16-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'calib' | 'mix' | 'cond' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'calib', 'mix', 'cond', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF16) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF16) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F16World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
const TARGET_LABEL: Record<string, string> = {
  ice: 'hielo', bath: 'baño', metal: 'metal en el baño', water0: 'agua antes', mix: 'mezcla', air: 'aire', ref: 'termómetro', cup: 'vaso vacío', water: 'agua',
  cupWater: 'vaso con agua', block_al: 'bloque de aluminio', block_cu: 'bloque de cobre', bar: 'final', delay: 'retardo',
};
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (qué, canal, registro, ensayo). */
const showOf = (r: ReadingF16) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.target && TARGET_LABEL[r.target]) parts.push(TARGET_LABEL[r.target]);
  if (r.channel) parts.push(`T${r.channel.slice(2)}`);
  if (r.run !== undefined) parts.push(`registro ${r.run}`);
  else if (r.kind === 'temperature' || r.kind === 'mass') parts.push(`ensayo ${r.trialId.slice(1)}`);
  if (r.setup?.bar) parts.push(r.setup.bar === 'barAl' ? 'barra Al' : 'barra Cu');
  return parts.join(' · ');
};

/**
 * Libreta digital de F16: cada dato bruto (masas, volumen, temperaturas del hielo, del baño, del agua, del metal y de
 * la mezcla, posiciones en la regla, temperaturas finales y retardos de los termopares) se importa de una lectura con
 * su id; C_cal, ΔT, c, T_eq predicha, Δx, gradiente, flujo y las incertidumbres los escribe el estudiante. La libreta
 * no calcula.
 */
export function NotebookPanelF16() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF16((s) => s.notebook);
  const setNb = useF16((s) => s.setNotebook);
  const toggle = useF16((s) => s.toggleNotebook);
  const savedAt = useF16((s) => s.savedAt);
  useF16((s) => s.version);
  const rt = useF16((s) => s.runtime);
  const attemptId = useF16((s) => s.attemptId);
  const wanted = useF16((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF16) => boolean) => all.filter(pred);
  const label = (r: ReadingF16) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F16Notebook, patch: Partial<Entry>) => void, opts: ReadingF16[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f16.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f16.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F16Notebook, v: string) => void, area = true) => {
    const idf = `f16-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f16.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF16[], path: string, set: (n: F16Notebook, id: string | null) => void, show: (r: ReadingF16) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F16Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF16['kind']) => of((r) => r.kind === k);
  const masses = kind('mass');
  const temps = kind('temperature');
  const probeT = temps.filter((r) => r.instrumentId !== 'logger01');
  const barT = temps.filter((r) => r.instrumentId === 'logger01');
  const rulers = kind('ruler');
  const delays = kind('delay');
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f16-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f16.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f16.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f16.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f16.nb.instrument')}</th><th>{t('f16.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f16.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F16.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f16.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f16.nb.inst.${k}`)} ${t('f16.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f16.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f16.nb.inst.${k}`)} ${t('f16.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f16.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f16.nb.setup')}</h3>
            {SETUP_FIELDS_F16.map((k) => cell(`${t(`f16.nb.setupF.${k}`)} (${SETUP_UNIT_F16[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), [], false))}
          </>
        )}
        {tab === 'calib' && (
          <>
            <p className="hint">{t('f16.nb.calibLead')}</p>
            {table([t('f16.nb.ice'), t('f16.nb.ref'), t('f16.nb.probeRef'), t('f16.nb.cupMass')], [[
              pick('hielo', nb.calib.iceId, probeT, 'calib.iceId', (n, id) => { n.calib.iceId = id; }),
              pick('ref', nb.calib.refId, temps.filter((r) => r.instrumentId === 'thermo01'), 'calib.refId', (n, id) => { n.calib.refId = id; }),
              pick('sonda', nb.calib.probeRefId, probeT, 'calib.probeRefId', (n, id) => { n.calib.probeRefId = id; }),
              pick('vaso', nb.calib.cupId, masses, 'calib.cupId', (n, id) => { n.calib.cupId = id; }),
            ]])}
            {table(['C_cal (J/K)'], [[num('Ccal', nb.calib.Ccal, 'calib.Ccal', (n, v) => { n.calib.Ccal = v; })]])}
          </>
        )}
        {tab === 'mix' && (
          <>
            <p className="hint">{t('f16.nb.mixLead')}</p>
            {table(['#', t('f16.nb.metal'), 'm_metal', 'm_agua', 'T_agua', 'T_metal', 'T_eq'], nb.mixRows.map((row, i) => [
              i + 1,
              <select key="m" aria-label={`${t('f16.nb.metal')} ${i + 1}`} value={row.metal} onChange={(e) => setNb((n) => { n.mixRows[i].metal = e.target.value; }, `mixRows.${i}.metal`, row.metal, e.target.value)}>
                <option value="">{t('nb.choose')}</option>
                {METALS_F16.map((m) => <option key={m} value={m}>{t(`f16.metal.${m}`)}</option>)}
              </select>,
              pick(`mm ${i + 1}`, row.mmId, masses, `mixRows.${i}.mmId`, (n, id) => { n.mixRows[i].mmId = id; }),
              pick(`mw ${i + 1}`, row.mwId, masses, `mixRows.${i}.mwId`, (n, id) => { n.mixRows[i].mwId = id; }),
              pick(`Tw ${i + 1}`, row.tw0Id, probeT, `mixRows.${i}.tw0Id`, (n, id) => { n.mixRows[i].tw0Id = id; }),
              pick(`Tm ${i + 1}`, row.tm0Id, probeT, `mixRows.${i}.tm0Id`, (n, id) => { n.mixRows[i].tm0Id = id; }),
              pick(`Teq ${i + 1}`, row.teqId, probeT, `mixRows.${i}.teqId`, (n, id) => { n.mixRows[i].teqId = id; }),
            ]))}
            {table(['#', 'ΔT_agua (K)', 'ΔT_metal (K)', 'c (J/(kg·K))', t('f16.nb.teqPred')], nb.mixRows.map((row, i) => [
              i + 1,
              num(`dTw ${i + 1}`, row.dTw, `mixRows.${i}.dTw`, (n, v) => { n.mixRows[i].dTw = v; }),
              num(`dTm ${i + 1}`, row.dTm, `mixRows.${i}.dTm`, (n, v) => { n.mixRows[i].dTm = v; }),
              num(`c ${i + 1}`, row.c, `mixRows.${i}.c`, (n, v) => { n.mixRows[i].c = v; }),
              num(`Teq pred ${i + 1}`, row.teqPred, `mixRows.${i}.teqPred`, (n, v) => { n.mixRows[i].teqPred = v; }),
            ]))}
          </>
        )}
        {tab === 'cond' && (
          <>
            <p className="hint">{t('f16.nb.condLead')}</p>
            {table(['#', t('f16.nb.bar'), 'x₁', 'x₂', 'T₁', 'T₂', t('f16.nb.delay')], nb.condRows.map((row, i) => [
              i + 1,
              <select key="b" aria-label={`${t('f16.nb.bar')} ${i + 1}`} value={row.bar} onChange={(e) => setNb((n) => { n.condRows[i].bar = e.target.value; }, `condRows.${i}.bar`, row.bar, e.target.value)}>
                <option value="">{t('nb.choose')}</option>
                {BARS_F16.map((b) => <option key={b} value={b}>{t(`f16.obj.${b}`)}</option>)}
              </select>,
              pick(`x1 ${i + 1}`, row.x1Id, rulers, `condRows.${i}.x1Id`, (n, id) => { n.condRows[i].x1Id = id; }),
              pick(`x2 ${i + 1}`, row.x2Id, rulers, `condRows.${i}.x2Id`, (n, id) => { n.condRows[i].x2Id = id; }),
              pick(`T1 ${i + 1}`, row.t1Id, barT, `condRows.${i}.t1Id`, (n, id) => { n.condRows[i].t1Id = id; }),
              pick(`T2 ${i + 1}`, row.t2Id, barT, `condRows.${i}.t2Id`, (n, id) => { n.condRows[i].t2Id = id; }),
              pick(`d ${i + 1}`, row.dId, delays, `condRows.${i}.dId`, (n, id) => { n.condRows[i].dId = id; }),
            ]))}
            {table(['#', 'Δx (m)', 'dT/dx (K/m)', 'q̇ (W)'], nb.condRows.map((row, i) => [
              i + 1,
              num(`dx ${i + 1}`, row.dx, `condRows.${i}.dx`, (n, v) => { n.condRows[i].dx = v; }),
              num(`grad ${i + 1}`, row.grad, `condRows.${i}.grad`, (n, v) => { n.condRows[i].grad = v; }),
              num(`q ${i + 1}`, row.q, `condRows.${i}.q`, (n, v) => { n.condRows[i].q = v; }),
            ]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f16.nb.calcLead')}</p>
            {CALC_FIELDS_F16.map((k) => cell(`${t(`f16.nb.calc.${k}`)}${CALC_UNIT_F16[k] ? ` (${CALC_UNIT_F16[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F16.includes(k)))}
            <h3>{t('f16.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F16], ['mcq2', MCQ2_OPTIONS_F16], ['mcq3', MCQ3_OPTIONS_F16]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f16.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f16-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f16.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F16.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f16.nb.instrument')}</th><th>{t('f16.nb.value')}</th><th>{t('f16.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f16.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f16.flag.${f}`)).join(', ')}</td>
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
