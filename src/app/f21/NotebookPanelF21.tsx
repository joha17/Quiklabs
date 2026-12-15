import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF21 } from './store';
import {
  CALC_FIELDS_F21, CALC_UNIT_F21, CALC_WITH_U_F21, INSTRUMENTS_F21, MCQ1_OPTIONS_F21, MCQ2_OPTIONS_F21, QUESTIONS_F21, SETUP_FIELDS_F21,
  SETUP_UNIT_F21, type Entry, type F21Notebook,
} from '../../practices/practice-f21/notebook';
import type { F21World, ReadingF21 } from '../../simulation/f21-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'earth' | 'map' | 'super' | 'coilI' | 'coilN' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'earth', 'map', 'super', 'coilI', 'coilN', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF21) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF21) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F21World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
/** Lo que muestra una lectura en las listas: el valor con dónde y cómo se midió (sonda, eje, posición, vueltas). */
const showOf = (r: ReadingF21) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  const st = r.setup ?? {};
  if (r.kind === 'field') {
    const axis = Math.abs(st.pitch ?? 0) > 45 ? 'z' : `${Math.round(st.yaw ?? 0)}°`;
    if (r.instrumentId === 'probe1') parts.push(`S1 · (${fmt(st.px !== undefined ? st.px - 170 : NaN, 1)}; ${fmt(st.py !== undefined ? st.py - 32 : NaN, 1)}) cm · eje ${axis}${st.magnetOn ? ' · imán' : ''}`);
    else parts.push(`S2 · s ${fmt(st.s, 1)} cm · N ${st.N ?? '—'} · I ${fmt(st.I, 2)} A`);
  } else if (r.kind === 'heading') parts.push(st.cOnGrid ? `tablero (${fmt(st.cx, 1)}; ${fmt(st.cy, 1)}) cm${st.magnetOn ? ' · imán' : ''}` : 'mesa');
  else if (r.kind === 'current') parts.push(`N ${st.N ?? '—'}`);
  return parts.join(' · ');
};

/**
 * Libreta digital de F21: cada dato bruto (rumbos, inclinación, componentes del campo, corrientes, vueltas y
 * temperaturas) se importa de una lectura con su id; |B|, ángulos, razones, B de la bobina, pendientes y las
 * incertidumbres los escribe el estudiante. La libreta no calcula.
 */
export function NotebookPanelF21() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF21((s) => s.notebook);
  const setNb = useF21((s) => s.setNotebook);
  const toggle = useF21((s) => s.toggleNotebook);
  const savedAt = useF21((s) => s.savedAt);
  useF21((s) => s.version);
  const rt = useF21((s) => s.runtime);
  const attemptId = useF21((s) => s.attemptId);
  const wanted = useF21((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF21) => boolean) => all.filter(pred);
  const label = (r: ReadingF21) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F21Notebook, patch: Partial<Entry>) => void, opts: ReadingF21[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f21.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f21.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F21Notebook, v: string) => void, area = true) => {
    const idf = `f21-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f21.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF21[], path: string, set: (n: F21Notebook, id: string | null) => void, show: (r: ReadingF21) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F21Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF21['kind']) => of((r) => r.kind === k);
  const headings = kind('heading');
  const dips = kind('dip');
  const fields = kind('field');
  const f1 = fields.filter((r) => r.instrumentId === 'probe1');
  const f2 = fields.filter((r) => r.instrumentId === 'probe2');
  const currents = kind('current');
  const turns = kind('turns');
  const temps = kind('temperature');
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f21-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f21.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f21.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f21.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f21.nb.instrument')}</th><th>{t('f21.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f21.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F21.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f21.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f21.nb.inst.${k}`)} ${t('f21.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f21.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f21.nb.inst.${k}`)} ${t('f21.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f21.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f21.nb.setup')}</h3>
            {SETUP_FIELDS_F21.map((k) => cell(`${t(`f21.nb.setupF.${k}`)} (${SETUP_UNIT_F21[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), [], false))}
          </>
        )}
        {tab === 'earth' && (
          <>
            <p className="hint">{t('f21.nb.earthLead')}</p>
            {table([t('f21.nb.heading'), t('f21.nb.dip'), 'Bx', 'By', 'Bz'], [[
              pick('h', nb.earth.hId, headings, 'earth.hId', (n, id) => { n.earth.hId = id; }),
              pick('I', nb.earth.dId, dips, 'earth.dId', (n, id) => { n.earth.dId = id; }),
              pick('Bx', nb.earth.bxId, f1, 'earth.bxId', (n, id) => { n.earth.bxId = id; }),
              pick('By', nb.earth.byId, f1, 'earth.byId', (n, id) => { n.earth.byId = id; }),
              pick('Bz', nb.earth.bzId, f1, 'earth.bzId', (n, id) => { n.earth.bzId = id; }),
            ]])}
            {table(['B_h (µT)', 'I (°)', '|B| (µT)', t('f21.nb.decl')], [[
              num('Bh', nb.earth.bh, 'earth.bh', (n, v) => { n.earth.bh = v; }),
              num('incl', nb.earth.incl, 'earth.incl', (n, v) => { n.earth.incl = v; }),
              num('|B|', nb.earth.bTotal, 'earth.bTotal', (n, v) => { n.earth.bTotal = v; }),
              num('decl', nb.earth.decl, 'earth.decl', (n, v) => { n.earth.decl = v; }),
            ]])}
          </>
        )}
        {tab === 'map' && (
          <>
            <p className="hint">{t('f21.nb.mapLead')}</p>
            {table(['#', 'Bx', 'By', '|B| (µT)', `${t('f21.nb.angle')} (°)`], nb.mapRows.map((row, i) => [
              i + 1,
              pick(`Bx ${i + 1}`, row.bxId, f1, `mapRows.${i}.bxId`, (n, id) => { n.mapRows[i].bxId = id; }),
              pick(`By ${i + 1}`, row.byId, f1, `mapRows.${i}.byId`, (n, id) => { n.mapRows[i].byId = id; }),
              num(`|B| ${i + 1}`, row.mag, `mapRows.${i}.mag`, (n, v) => { n.mapRows[i].mag = v; }),
              num(`ang ${i + 1}`, row.ang, `mapRows.${i}.ang`, (n, v) => { n.mapRows[i].ang = v; }),
            ]))}
            <h3>{t('f21.nb.axial')}</h3>
            {table(['B(r₁)', 'B(r₂)', 'r₁ (cm)', 'r₂ (cm)', t('f21.nb.ratio')], [[
              pick('B1', nb.axial.aId, f1, 'axial.aId', (n, id) => { n.axial.aId = id; }),
              pick('B2', nb.axial.bId, f1, 'axial.bId', (n, id) => { n.axial.bId = id; }),
              num('r1', nb.axial.r1, 'axial.r1', (n, v) => { n.axial.r1 = v; }),
              num('r2', nb.axial.r2, 'axial.r2', (n, v) => { n.axial.r2 = v; }),
              num('ratio', nb.axial.ratio, 'axial.ratio', (n, v) => { n.axial.ratio = v; }),
            ]])}
          </>
        )}
        {tab === 'super' && (
          <>
            <p className="hint">{t('f21.nb.superLead')}</p>
            {table(['#', t('f21.nb.heading'), 'Bx', `${t('f21.nb.bComp')} (µT)`, `${t('f21.nb.bHall')} (µT)`], nb.superRows.map((row, i) => [
              i + 1,
              pick(`h ${i + 1}`, row.hId, headings, `superRows.${i}.hId`, (n, id) => { n.superRows[i].hId = id; }),
              pick(`B ${i + 1}`, row.bId, f1, `superRows.${i}.bId`, (n, id) => { n.superRows[i].bId = id; }),
              num(`bComp ${i + 1}`, row.bComp, `superRows.${i}.bComp`, (n, v) => { n.superRows[i].bComp = v; }),
              num(`bHall ${i + 1}`, row.bHall, `superRows.${i}.bHall`, (n, v) => { n.superRows[i].bHall = v; }),
            ]))}
          </>
        )}
        {tab === 'coilI' && (
          <>
            <p className="hint">{t('f21.nb.coilILead')}</p>
            {table(['#', 'I', 'B', 'T', `B_bob (µT)`], nb.coilIRows.map((row, i) => [
              i + 1,
              pick(`I ${i + 1}`, row.iId, currents, `coilIRows.${i}.iId`, (n, id) => { n.coilIRows[i].iId = id; }),
              pick(`B ${i + 1}`, row.bId, f2, `coilIRows.${i}.bId`, (n, id) => { n.coilIRows[i].bId = id; }),
              pick(`T ${i + 1}`, row.tId, temps, `coilIRows.${i}.tId`, (n, id) => { n.coilIRows[i].tId = id; }),
              num(`Bcoil ${i + 1}`, row.bCoil, `coilIRows.${i}.bCoil`, (n, v) => { n.coilIRows[i].bCoil = v; }),
            ]))}
          </>
        )}
        {tab === 'coilN' && (
          <>
            <p className="hint">{t('f21.nb.coilNLead')}</p>
            {table(['#', 'N', 'I', 'B', `B_bob (µT)`], nb.coilNRows.map((row, i) => [
              i + 1,
              pick(`N ${i + 1}`, row.nId, turns, `coilNRows.${i}.nId`, (n, id) => { n.coilNRows[i].nId = id; }),
              pick(`I ${i + 1}`, row.iId, currents, `coilNRows.${i}.iId`, (n, id) => { n.coilNRows[i].iId = id; }),
              pick(`B ${i + 1}`, row.bId, f2, `coilNRows.${i}.bId`, (n, id) => { n.coilNRows[i].bId = id; }),
              num(`Bcoil ${i + 1}`, row.bCoil, `coilNRows.${i}.bCoil`, (n, v) => { n.coilNRows[i].bCoil = v; }),
            ]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f21.nb.calcLead')}</p>
            {CALC_FIELDS_F21.map((k) => cell(`${t(`f21.nb.calc.${k}`)}${CALC_UNIT_F21[k] ? ` (${CALC_UNIT_F21[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F21.includes(k)))}
            <h3>{t('f21.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F21], ['mcq2', MCQ2_OPTIONS_F21]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f21.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f21-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f21.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F21.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f21.nb.instrument')}</th><th>{t('f21.nb.value')}</th><th>{t('f21.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f21.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f21.flag.${f}`)).join(', ')}</td>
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
