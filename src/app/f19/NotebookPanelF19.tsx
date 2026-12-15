import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF19 } from './store';
import {
  CALC_FIELDS_F19, CALC_UNIT_F19, CALC_WITH_U_F19, INSTRUMENTS_F19, MCQ1_OPTIONS_F19, MCQ2_OPTIONS_F19, QUESTIONS_F19, REFLECTIONS_F19, SETUP_FIELDS_F19,
  SETUP_UNIT_F19, type Entry, type F19Notebook,
} from '../../practices/practice-f19/notebook';
import type { F19World, ReadingF19 } from '../../simulation/f19-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'calib' | 'pulse' | 'standing' | 'sound' | 'beats' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'calib', 'pulse', 'standing', 'sound', 'beats', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF19) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF19) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F19World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (canal, pulso, máximo, registro, regla). */
const showOf = (r: ReadingF19) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.kind === 'arrival') parts.push(`registro ${r.run} · ${r.channel} · pulso ${r.index}`);
  else if (r.kind === 'envelope') parts.push(`registro ${r.run} · máximo ${r.index} · ${fmt(r.aux, 3)} Pa`);
  else if (r.kind === 'amplitude') parts.push(`registro ${r.run} · ${r.channel}`);
  else if (r.kind === 'frequency') parts.push(`registro ${r.run}`);
  else if (r.kind === 'ruler' && r.target) parts.push(r.target === 's1' ? 'sensor 1' : r.target === 's2' ? 'sensor 2' : r.target === 'mic' ? 'micrófono' : 'largo');
  return parts.join(' · ');
};

/**
 * Libreta digital de F19: cada dato bruto (tensión, masa de la muestra, posiciones en la regla, llegadas de los pulsos,
 * amplitudes, frecuencias, temperatura y máximos de la envolvente) se importa de una lectura con su id; μ, v, λ, n, c,
 * N, f_p, la polaridad del reflejo y las incertidumbres los escribe el estudiante. La libreta no calcula.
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
  const tensions = kind('tension');
  const masses = kind('mass');
  const rulers = kind('ruler');
  const lengths = rulers.filter((r) => r.target === 'length');
  const sensorPos = rulers.filter((r) => r.target === 's1' || r.target === 's2');
  const micPos = rulers.filter((r) => r.target === 'mic');
  const arrivals = kind('arrival');
  const stringArr = arrivals.filter((r) => r.channel === 's1' || r.channel === 's2');
  const soundArr = arrivals.filter((r) => r.channel === 'm1');
  const drives = kind('drive');
  const amps = kind('amplitude');
  const temps = kind('temperature');
  const freqs = kind('frequency');
  const envs = kind('envelope');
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
        {tab === 'calib' && (
          <>
            <p className="hint">{t('f19.nb.calibLead')}</p>
            {table([t('f19.nb.tension'), t('f19.nb.mass'), t('f19.nb.length')], [[
              pick('T', nb.calib.tId, tensions, 'calib.tId', (n, id) => { n.calib.tId = id; }),
              pick('m', nb.calib.mId, masses, 'calib.mId', (n, id) => { n.calib.mId = id; }),
              pick('L', nb.calib.lId, lengths, 'calib.lId', (n, id) => { n.calib.lId = id; }),
            ]])}
            {table(['μ (kg/m)', 'v (m/s)', 'f₁ (Hz)'], [[
              num('μ', nb.calib.mu, 'calib.mu', (n, v) => { n.calib.mu = v; }),
              num('vPred', nb.calib.vPred, 'calib.vPred', (n, v) => { n.calib.vPred = v; }),
              num('f1Pred', nb.calib.f1Pred, 'calib.f1Pred', (n, v) => { n.calib.f1Pred = v; }),
            ]])}
          </>
        )}
        {tab === 'pulse' && (
          <>
            <p className="hint">{t('f19.nb.pulseLead')}</p>
            {table([t('f19.nb.x1'), t('f19.nb.x2')], [[
              pick('x1', nb.pulse.x1Id, sensorPos, 'pulse.x1Id', (n, id) => { n.pulse.x1Id = id; }),
              pick('x2', nb.pulse.x2Id, sensorPos, 'pulse.x2Id', (n, id) => { n.pulse.x2Id = id; }),
            ]])}
            {table([t('f19.nb.arrA'), t('f19.nb.arrB'), t('f19.nb.arrR')], [[
              pick('tA', nb.pulse.aId, stringArr, 'pulse.aId', (n, id) => { n.pulse.aId = id; }),
              pick('tB', nb.pulse.bId, stringArr, 'pulse.bId', (n, id) => { n.pulse.bId = id; }),
              pick('tR', nb.pulse.rId, stringArr, 'pulse.rId', (n, id) => { n.pulse.rId = id; }),
            ]])}
            {table([t('f19.nb.reflection'), 'Δt (s)', 'v (m/s)'], [[
              <select key="refl" aria-label={t('f19.nb.reflection')} value={nb.pulse.reflection} onChange={(e) => setNb((n) => { n.pulse.reflection = e.target.value; }, 'pulse.reflection', nb.pulse.reflection, e.target.value)}>
                <option value="">{t('nb.choose')}</option>
                {REFLECTIONS_F19.map((c) => <option key={c} value={c}>{t(`f19.nb.refl.${c}`)}</option>)}
              </select>,
              num('Δt', nb.pulse.dt, 'pulse.dt', (n, v) => { n.pulse.dt = v; }),
              num('v', nb.pulse.v, 'pulse.v', (n, v) => { n.pulse.v = v; }),
            ]])}
          </>
        )}
        {tab === 'standing' && (
          <>
            <p className="hint">{t('f19.nb.standLead')}</p>
            {table(['#', t('f19.nb.drive'), t('f19.nb.antinode'), t('f19.nb.node'), 'n', 'λ (m)', 'v (m/s)'], nb.standRows.map((row, i) => [
              i + 1,
              pick(`f ${i + 1}`, row.fId, drives, `standRows.${i}.fId`, (n, id) => { n.standRows[i].fId = id; }),
              pick(`A ${i + 1}`, row.aId, amps, `standRows.${i}.aId`, (n, id) => { n.standRows[i].aId = id; }),
              pick(`B ${i + 1}`, row.bId, amps, `standRows.${i}.bId`, (n, id) => { n.standRows[i].bId = id; }),
              num(`n ${i + 1}`, row.n, `standRows.${i}.n`, (n, v) => { n.standRows[i].n = v; }),
              num(`λ ${i + 1}`, row.lambda, `standRows.${i}.lambda`, (n, v) => { n.standRows[i].lambda = v; }),
              num(`v ${i + 1}`, row.v, `standRows.${i}.v`, (n, v) => { n.standRows[i].v = v; }),
            ]))}
          </>
        )}
        {tab === 'sound' && (
          <>
            <p className="hint">{t('f19.nb.soundLead')}</p>
            {table(['#', 'T (°C)', 'd₁', 'd₂', 't₁', 't₂', 'c (m/s)', t('f19.nb.cPred')], nb.soundRows.map((row, i) => [
              i + 1,
              pick(`T ${i + 1}`, row.tempId, temps, `soundRows.${i}.tempId`, (n, id) => { n.soundRows[i].tempId = id; }),
              pick(`d1 ${i + 1}`, row.d1Id, micPos, `soundRows.${i}.d1Id`, (n, id) => { n.soundRows[i].d1Id = id; }),
              pick(`d2 ${i + 1}`, row.d2Id, micPos, `soundRows.${i}.d2Id`, (n, id) => { n.soundRows[i].d2Id = id; }),
              pick(`t1 ${i + 1}`, row.t1Id, soundArr, `soundRows.${i}.t1Id`, (n, id) => { n.soundRows[i].t1Id = id; }),
              pick(`t2 ${i + 1}`, row.t2Id, soundArr, `soundRows.${i}.t2Id`, (n, id) => { n.soundRows[i].t2Id = id; }),
              num(`c ${i + 1}`, row.c, `soundRows.${i}.c`, (n, v) => { n.soundRows[i].c = v; }),
              num(`cPred ${i + 1}`, row.cPred, `soundRows.${i}.cPred`, (n, v) => { n.soundRows[i].cPred = v; }),
            ]))}
          </>
        )}
        {tab === 'beats' && (
          <>
            <p className="hint">{t('f19.nb.beatsLead')}</p>
            {table(['f₁', 'f₂', t('f19.nb.maxA'), t('f19.nb.maxB')], [[
              pick('f1', nb.beats.f1Id, freqs, 'beats.f1Id', (n, id) => { n.beats.f1Id = id; }),
              pick('f2', nb.beats.f2Id, freqs, 'beats.f2Id', (n, id) => { n.beats.f2Id = id; }),
              pick('eA', nb.beats.aId, envs, 'beats.aId', (n, id) => { n.beats.aId = id; }),
              pick('eB', nb.beats.bId, envs, 'beats.bId', (n, id) => { n.beats.bId = id; }),
            ]])}
            {table(['N', 'f_p (Hz)'], [[
              num('N', nb.beats.N, 'beats.N', (n, v) => { n.beats.N = v; }),
              num('fBeat', nb.beats.fBeat, 'beats.fBeat', (n, v) => { n.beats.fBeat = v; }),
            ]])}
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
