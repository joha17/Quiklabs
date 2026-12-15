import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF24 } from './store';
import {
  CALC_FIELDS_F24, CALC_UNIT_F24, CALC_WITH_U_F24, INSTRUMENTS_F24, MCQ1_OPTIONS_F24, MCQ2_OPTIONS_F24, OMEGA_UNITS_F24, QUESTIONS_F24,
  SETUP_FIELDS_F24, SETUP_UNIT_F24, type CompareRow, type Entry, type F24Notebook,
} from '../../practices/practice-f24/notebook';
import type { F24World, ReadingF24, ReadingKindF24 } from '../../simulation/f24-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'speed' | 'compare' | 'load' | 'energy' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'speed', 'compare', 'load', 'energy', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF24) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF24) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F24World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
const INST: Record<string, string> = { vm01: 'voltímetro', tacho01: 'tacómetro', scope01: 'analizador' };
/** Lo que muestra una lectura en las listas: valor, instrumento, captura y montaje (vueltas, entrehierro, carga). */
const showOf = (r: ReadingF24) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`, INST[r.instrumentId] ?? r.instrumentId];
  if (r.run != null) parts.push(`captura ${r.run}`);
  const s = r.setup;
  if (s) {
    if (s.n != null) parts.push(`${s.n} vueltas`);
    if (s.gapWide != null) parts.push(s.gapWide ? 'entrehierro ancho' : 'entrehierro angosto');
    if (s.closed) parts.push(`carga ${fmt(s.loadOhm ?? NaN, 0)} Ω`);
    else if (s.closed === false) parts.push('circuito abierto');
  }
  return parts.join(' · ');
};

/**
 * Libreta digital de F24: cada dato bruto (V_rms del voltímetro, rpm del tacómetro, pico, frecuencia, par, corriente y
 * potencias del analizador) se importa de una lectura con su id; ω, fem predicha, cocientes, pérdidas, eficiencia e
 * incertidumbres los escribe el estudiante. La libreta no calcula.
 */
export function NotebookPanelF24() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF24((s) => s.notebook);
  const setNb = useF24((s) => s.setNotebook);
  const toggle = useF24((s) => s.toggleNotebook);
  const savedAt = useF24((s) => s.savedAt);
  useF24((s) => s.version);
  const rt = useF24((s) => s.runtime);
  const attemptId = useF24((s) => s.attemptId);
  const wanted = useF24((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const kind = (k: ReadingKindF24) => all.filter((r) => r.kind === k);
  const label = (r: ReadingF24) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F24Notebook, patch: Partial<Entry>) => void, withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
    </div>
  );
  const text = (path: string, value: string, set: (n: F24Notebook, v: string) => void) => {
    const idf = `f24-${path}`;
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f24.nb.f.${path}`)}</label>
        <textarea id={idf} value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF24[], path: string, set: (n: F24Notebook, id: string | null) => void) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F24Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );
  const table = (head: React.ReactNode[], rows: React.ReactNode[][]) => (
    <div className="table-scroll">
      <table className="data">
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
  const speeds = kind('speed');
  const peaks = kind('peak');
  const torques = kind('torque');
  const cmpRow = (key: 'nRow' | 'bRow') => {
    const row: CompareRow = nb[key];
    return [
      t(`f24.nb.${key}`),
      pick(`rpm ${key}`, row.tachId, speeds, `${key}.tachId`, (n, id) => { n[key].tachId = id; }),
      pick(`V_pico ${key}`, row.peakId, peaks, `${key}.peakId`, (n, id) => { n[key].peakId = id; }),
      num(`N ${key}`, row.n, `${key}.n`, (n, v) => { n[key].n = v; }),
      num(`B ${key}`, row.b, `${key}.b`, (n, v) => { n[key].b = v; }),
      num(`ε ${key}`, row.epsPred, `${key}.epsPred`, (n, v) => { n[key].epsPred = v; }),
    ];
  };

  return (
    <aside className="drawer notebook" aria-label={t('nb.title')}>
      <div className="drawer-head">
        <h2>📓 {t('nb.title')}</h2>
        <span style={{ flex: 1 }} />
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f24-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f24.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f24.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f24.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f24.nb.instrument')}</th><th>{t('f24.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f24.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F24.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f24.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f24.nb.inst.${k}`)} ${t('f24.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f24.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f24.nb.inst.${k}`)} ${t('f24.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f24.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f24.nb.setup')}</h3>
            {SETUP_FIELDS_F24.map((k) => cell(`${t(`f24.nb.setupF.${k}`)} (${SETUP_UNIT_F24[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), false))}
          </>
        )}
        {tab === 'speed' && (
          <>
            <p className="hint">{t('f24.nb.speedLead')}</p>
            {table(['#', 'rpm', 'f (Hz)', 'V_pico (V)', 'V_rms (V)', 'ω', t('f24.nb.unit'), t('f24.nb.epsPred'), 'V_rms/V_pico'], nb.speedRows.map((row, i) => [
              i + 1,
              pick(`rpm ${i + 1}`, row.tachId, speeds, `speedRows.${i}.tachId`, (n, id) => { n.speedRows[i].tachId = id; }),
              pick(`f ${i + 1}`, row.freqId, kind('freq'), `speedRows.${i}.freqId`, (n, id) => { n.speedRows[i].freqId = id; }),
              pick(`V_pico ${i + 1}`, row.peakId, peaks, `speedRows.${i}.peakId`, (n, id) => { n.speedRows[i].peakId = id; }),
              pick(`V_rms ${i + 1}`, row.rmsId, [...kind('vrms'), ...kind('vdc')], `speedRows.${i}.rmsId`, (n, id) => { n.speedRows[i].rmsId = id; }),
              num(`ω ${i + 1}`, row.omega, `speedRows.${i}.omega`, (n, v) => { n.speedRows[i].omega = v; }),
              <select key="u" aria-label={`${t('f24.nb.unit')} ${i + 1}`} value={row.omegaUnit} onChange={(e) => setNb((n) => { n.speedRows[i].omegaUnit = e.target.value; }, `speedRows.${i}.omegaUnit`, row.omegaUnit, e.target.value)}>
                <option value="">—</option>
                {OMEGA_UNITS_F24.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>,
              num(`ε ${i + 1}`, row.epsPred, `speedRows.${i}.epsPred`, (n, v) => { n.speedRows[i].epsPred = v; }),
              num(`cociente ${i + 1}`, row.ratio, `speedRows.${i}.ratio`, (n, v) => { n.speedRows[i].ratio = v; }),
            ]))}
          </>
        )}
        {tab === 'compare' && (
          <>
            <p className="hint">{t('f24.nb.compareLead')}</p>
            {table(['', 'rpm', 'V_pico (V)', 'N', 'B (T)', t('f24.nb.epsPred')], [cmpRow('nRow'), cmpRow('bRow')])}
          </>
        )}
        {tab === 'load' && (
          <>
            <p className="hint">{t('f24.nb.loadLead')}</p>
            {table(['rpm', t('f24.nb.peakOpen'), t('f24.nb.peakLoad'), t('f24.nb.tauOpen'), t('f24.nb.tauLoad')], [[
              pick('rpm carga', nb.loadRow.tachId, speeds, 'loadRow.tachId', (n, id) => { n.loadRow.tachId = id; }),
              pick(t('f24.nb.peakOpen'), nb.loadRow.peakOpenId, peaks, 'loadRow.peakOpenId', (n, id) => { n.loadRow.peakOpenId = id; }),
              pick(t('f24.nb.peakLoad'), nb.loadRow.peakLoadId, peaks, 'loadRow.peakLoadId', (n, id) => { n.loadRow.peakLoadId = id; }),
              pick(t('f24.nb.tauOpen'), nb.loadRow.tauOpenId, torques, 'loadRow.tauOpenId', (n, id) => { n.loadRow.tauOpenId = id; }),
              pick(t('f24.nb.tauLoad'), nb.loadRow.tauLoadId, torques, 'loadRow.tauLoadId', (n, id) => { n.loadRow.tauLoadId = id; }),
            ]])}
            {table([t('f24.nb.vPred'), t('f24.nb.dTau')], [[
              num(t('f24.nb.vPred'), nb.loadRow.vPred, 'loadRow.vPred', (n, v) => { n.loadRow.vPred = v; }),
              num(t('f24.nb.dTau'), nb.loadRow.dTau, 'loadRow.dTau', (n, v) => { n.loadRow.dTau = v; }),
            ]])}
          </>
        )}
        {tab === 'energy' && (
          <>
            <p className="hint">{t('f24.nb.energyLead')}</p>
            {table(['P_entrada (W)', 'P_salida (W)', 'I_rms (A)', 'rpm'], [[
              pick('P_entrada', nb.energyRow.pinId, kind('pin'), 'energyRow.pinId', (n, id) => { n.energyRow.pinId = id; }),
              pick('P_salida', nb.energyRow.poutId, kind('pout'), 'energyRow.poutId', (n, id) => { n.energyRow.poutId = id; }),
              pick('I_rms', nb.energyRow.irmsId, kind('current'), 'energyRow.irmsId', (n, id) => { n.energyRow.irmsId = id; }),
              pick('rpm energía', nb.energyRow.tachId, speeds, 'energyRow.tachId', (n, id) => { n.energyRow.tachId = id; }),
            ]])}
            {table([t('f24.nb.pcu'), t('f24.nb.pfric'), 'η'], [[
              num(t('f24.nb.pcu'), nb.energyRow.pcu, 'energyRow.pcu', (n, v) => { n.energyRow.pcu = v; }),
              num(t('f24.nb.pfric'), nb.energyRow.pfric, 'energyRow.pfric', (n, v) => { n.energyRow.pfric = v; }),
              num('η', nb.energyRow.eta, 'energyRow.eta', (n, v) => { n.energyRow.eta = v; }),
            ]])}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f24.nb.calcLead')}</p>
            {CALC_FIELDS_F24.map((k) => cell(`${t(`f24.nb.calc.${k}`)}${CALC_UNIT_F24[k] !== '—' ? ` (${CALC_UNIT_F24[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), CALC_WITH_U_F24.includes(k)))}
            <h3>{t('f24.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F24], ['mcq2', MCQ2_OPTIONS_F24]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f24.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f24-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f24.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F24.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f24.nb.kind')}</th><th>{t('f24.nb.value')}</th><th>{t('f24.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f24.kindRead.${r.kind}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f24.flag.${f}`)).join(', ')}</td>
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
