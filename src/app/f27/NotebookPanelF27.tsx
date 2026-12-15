import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF27 } from './store';
import {
  CALC_FIELDS_F27, CALC_UNIT_F27, CALC_WITH_U_F27, F0_UNITS_F27, INSTRUMENTS_F27, MCQ1_OPTIONS_F27, MCQ2_OPTIONS_F27, MCQ3_OPTIONS_F27, QUESTIONS_F27,
  type Entry, type F27Notebook,
} from '../../practices/practice-f27/notebook';
import type { F27World, ReadingF27 } from '../../simulation/f27-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'comp' | 'sweep' | 'resonance' | 'transient' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'comp', 'sweep', 'resonance', 'transient', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF27) => Math.max(0, Math.min(8, Math.round(-Math.log10(r.resolution) + 0.01)));
const warnOf = (r: ReadingF27) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F27World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
const TARGET: Record<string, string> = { in: 'zócalo in', s3: 'zócalo s3', gen: 'salida del generador' };
const KIND: Record<string, string> = { vpp: 'Vpp', freq: 'f', phase: 'φ', trace: 'cursor', lcrR: 'R', lcrL: 'L', lcrC: 'C', vac: 'V~', aac: 'I~', gen: 'generador' };
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (registro, canal, instante, módulo, puntas). */
const showOf = (r: ReadingF27) => {
  const parts: string[] = [`${KIND[r.kind] ?? r.kind} ${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.kind === 'trace') parts.push(`registro ${r.run} · ${(r.channel ?? '').toUpperCase()} · t = ${fmt(r.aux, 5)} s`);
  else if (r.run !== undefined) parts.push(`registro ${r.run} · ${(r.channel ?? '').toUpperCase()} · ${fmt(r.setup?.freq, 0)} Hz`);
  else if (r.kind === 'gen') parts.push(`${fmt(r.aux, 2)} Vpp`);
  else if (r.kind === 'lcrL' || r.kind === 'lcrC') parts.push(`${r.target ?? ''} · Rs ${fmt(r.aux, 2)} Ω`);
  else if (r.target) parts.push(TARGET[r.target] ?? r.target);
  return parts.join(' · ');
};

/**
 * Libreta digital de F27: cada dato bruto (valores del LCR, Vpp, frecuencia y desfase medidos por el osciloscopio,
 * picos del transitorio con el cursor, pantalla del generador) se importa de una lectura con su id; I_rms, T_d, α,
 * f₀, Q, potencias e incertidumbres los escribe el estudiante. La libreta no calcula.
 */
export function NotebookPanelF27() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF27((s) => s.notebook);
  const setNb = useF27((s) => s.setNotebook);
  const toggle = useF27((s) => s.toggleNotebook);
  const savedAt = useF27((s) => s.savedAt);
  useF27((s) => s.version);
  const rt = useF27((s) => s.runtime);
  const attemptId = useF27((s) => s.attemptId);
  const wanted = useF27((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF27) => boolean) => all.filter(pred);
  const label = (r: ReadingF27) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F27Notebook, patch: Partial<Entry>) => void, opts: ReadingF27[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f27.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f27.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F27Notebook, v: string) => void, area = true) => {
    const idf = `f27-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f27.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF27[], path: string, set: (n: F27Notebook, id: string | null) => void, show: (r: ReadingF27) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F27Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF27['kind']) => of((r) => r.kind === k);
  const vpps = kind('vpp');
  const freqs = of((r) => r.kind === 'freq' || r.kind === 'gen');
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f27-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f27.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f27.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f27.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f27.nb.instrument')}</th><th>{t('f27.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f27.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F27.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f27.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f27.nb.inst.${k}`)} ${t('f27.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f27.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f27.nb.inst.${k}`)} ${t('f27.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f27.nb.st.${s}`)}</option>)}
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
            <p className="hint">{t('f27.nb.compLead')}</p>
            {table(['R (Ω)', 'L (mH)', 'C'], [[
              pick('R', nb.comp.rId, kind('lcrR'), 'comp.rId', (n, id) => { n.comp.rId = id; }),
              pick('L', nb.comp.lId, kind('lcrL'), 'comp.lId', (n, id) => { n.comp.lId = id; }),
              pick('C', nb.comp.cId, kind('lcrC'), 'comp.cId', (n, id) => { n.comp.cId = id; }),
            ]])}
          </>
        )}
        {tab === 'sweep' && (
          <>
            <p className="hint">{t('f27.nb.sweepLead')}</p>
            {table(['#', 'f', 'V_in (Vpp)', 'V_R (Vpp)', 'φ (°)', 'I_rms (mA)'], nb.sweepRows.map((row, i) => [
              i + 1,
              pick(`f ${i + 1}`, row.fId, freqs, `sweepRows.${i}.fId`, (n, id) => { n.sweepRows[i].fId = id; }),
              pick(`Vin ${i + 1}`, row.vinId, vpps, `sweepRows.${i}.vinId`, (n, id) => { n.sweepRows[i].vinId = id; }),
              pick(`VR ${i + 1}`, row.vrId, vpps, `sweepRows.${i}.vrId`, (n, id) => { n.sweepRows[i].vrId = id; }),
              pick(`φ ${i + 1}`, row.phId, kind('phase'), `sweepRows.${i}.phId`, (n, id) => { n.sweepRows[i].phId = id; }),
              num(`Irms ${i + 1}`, row.irms, `sweepRows.${i}.irms`, (n, v) => { n.sweepRows[i].irms = v; }),
            ]))}
          </>
        )}
        {tab === 'resonance' && (
          <>
            <p className="hint">{t('f27.nb.resLead')}</p>
            {table(nb.resIds.map((_, i) => `${t('f27.nb.repeat')} ${i + 1}`), [nb.resIds.map((v, i) => pick(`res ${i + 1}`, v, vpps, `resIds.${i}`, (n, id) => { n.resIds[i] = id; }))])}
            <h3>{t('f27.nb.swap')}</h3>
            <p className="hint">{t('f27.nb.swapLead')}</p>
            {pick(t('f27.nb.swap'), nb.swapId, vpps, 'swapId', (n, id) => { n.swapId = id; })}
          </>
        )}
        {tab === 'transient' && (
          <>
            <p className="hint">{t('f27.nb.transientLead')}</p>
            {table(nb.transient.pIds.map((_, i) => `${t('f27.nb.peak')} ${i + 1}`), [nb.transient.pIds.map((v, i) => pick(`pico ${i + 1}`, v, kind('trace'), `transient.pIds.${i}`, (n, id) => { n.transient.pIds[i] = id; }))])}
            {table(['T_d (s)', 'α (1/s)'], [[
              num('Td', nb.transient.td, 'transient.td', (n, v) => { n.transient.td = v; }),
              num('alfa', nb.transient.alpha, 'transient.alpha', (n, v) => { n.transient.alpha = v; }),
            ]])}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f27.nb.calcLead')}</p>
            <div className="field">
              <label htmlFor="f27-f0unit">{t('f27.nb.f0Unit')}</label>
              <select id="f27-f0unit" value={nb.f0Unit} onChange={(e) => setNb((n) => { n.f0Unit = e.target.value; }, 'f0Unit', nb.f0Unit, e.target.value)}>
                <option value="">{t('nb.choose')}</option>
                {F0_UNITS_F27.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            {CALC_FIELDS_F27.map((k) => cell(`${t(`f27.nb.calc.${k}`)}${k === 'f0Pred' ? (nb.f0Unit ? ` (${nb.f0Unit})` : '') : CALC_UNIT_F27[k] && CALC_UNIT_F27[k] !== '—' ? ` (${CALC_UNIT_F27[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F27.includes(k)))}
            <h3>{t('f27.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F27], ['mcq2', MCQ2_OPTIONS_F27], ['mcq3', MCQ3_OPTIONS_F27]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f27.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f27-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f27.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F27.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f27.nb.instrument')}</th><th>{t('f27.nb.value')}</th><th>{t('f27.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f27.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f27.flag.${f.split(':').pop()}`, { defaultValue: f })).join(', ')}</td>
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
