import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF29 } from './store';
import {
  CALC_FIELDS_F29, CALC_UNIT_F29, CALC_UNIT_OPTIONS_F29, CALC_WITH_U_F29, INSTRUMENTS_F29, MCQ1_OPTIONS_F29, MCQ2_OPTIONS_F29, QUESTIONS_F29, SETUP_FIELDS_F29,
  SETUP_UNIT_F29, type Entry, type F29Notebook,
} from '../../practices/practice-f29/notebook';
import type { F29World, ReadingF29 } from '../../simulation/f29-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'refl' | 'refr' | 'crit' | 'mirror' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'refl', 'refr', 'crit', 'mirror', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF29) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF29) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F29World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
const BEAM: Record<string, string> = { incident: 'incidente', reflected: 'reflejado', refracted: 'refractado', critical: 'crítico' };
const CAR: Record<string, string> = { object: 'objeto', mirror: 'espejo', screen: 'pantalla' };
const FIL: Record<string, string> = { none: 'blanca', red: 'rojo', green: 'verde', blue: 'azul' };
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (haz, disco, filtro, carro). */
const showOf = (r: ReadingF29) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  const su = r.setup ?? {};
  if (r.kind === 'angle' || r.kind === 'critical') {
    parts.push(`${BEAM[r.target ?? ''] ?? r.target ?? ''}${r.ref === 'surface' ? ' (desde la superficie)' : ''}`);
    if (typeof su.phi === 'number') parts.push(`disco ${fmt(su.phi, 1)}°`);
    if (su.filter) parts.push(FIL[su.filter] ?? su.filter);
  } else if (r.kind === 'intensity') {
    if (typeof su.psi === 'number') parts.push(`brazo ${fmt(su.psi, 1)}°`);
    parts.push(su.item === 'none' ? 'sin elemento' : su.item === 'block' ? 'bloque' : su.item === 'mirror' ? 'espejo' : '');
  } else if (r.kind === 'ruler' && r.target) parts.push(CAR[r.target] ?? r.target);
  else if (r.kind === 'image') {
    if (typeof r.aux === 'number') parts.push(`borde ${fmt(r.aux, 1)} mm`);
    if (su.mounted) parts.push(su.mounted === 'concave' ? 'cóncavo' : 'convexo');
  }
  return parts.filter(Boolean).join(' · ');
};

/**
 * Libreta digital de F29: cada dato bruto (ángulos del disco, potencias del fotómetro, posiciones en la regla y alturas
 * de imagen) se importa de una lectura con su id; n, θc, R, T, d_o, d_i, f, m, las unidades y las incertidumbres los
 * escribe el estudiante. La libreta no calcula.
 */
export function NotebookPanelF29() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF29((s) => s.notebook);
  const setNb = useF29((s) => s.setNotebook);
  const toggle = useF29((s) => s.toggleNotebook);
  const savedAt = useF29((s) => s.savedAt);
  useF29((s) => s.version);
  const rt = useF29((s) => s.runtime);
  const attemptId = useF29((s) => s.attemptId);
  const wanted = useF29((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF29) => boolean) => all.filter(pred);
  const label = (r: ReadingF29) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F29Notebook, patch: Partial<Entry>) => void, opts: ReadingF29[] = [], withU = true, units?: string[]) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {units && (
        <select aria-label={`${t('f29.nb.unit')} — ${lab}`} value={e.unit ?? ''} onChange={(ev) => setNb((n) => set(n, { unit: ev.target.value }), `${path}.unit`, e.unit ?? '', ev.target.value)}>
          <option value="">{t('f29.nb.unit')}</option>
          {units.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      )}
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f29.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f29.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F29Notebook, v: string) => void, area = true) => {
    const idf = `f29-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f29.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF29[], path: string, set: (n: F29Notebook, id: string | null) => void, show: (r: ReadingF29) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F29Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF29['kind']) => of((r) => r.kind === k);
  const angles = kind('angle');
  const incid = angles.filter((r) => r.target === 'incident');
  const refl = angles.filter((r) => r.target === 'reflected');
  const refr = angles.filter((r) => r.target === 'refracted');
  const crits = kind('critical');
  const ints = kind('intensity');
  const rails = kind('ruler');
  const images = kind('image');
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f29-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f29.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f29.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f29.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f29.nb.instrument')}</th><th>{t('f29.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f29.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F29.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f29.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f29.nb.inst.${k}`)} ${t('f29.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f29.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f29.nb.inst.${k}`)} ${t('f29.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f29.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f29.nb.setup')}</h3>
            {SETUP_FIELDS_F29.map((k) => cell(`${t(`f29.nb.setupF.${k}`)} (${SETUP_UNIT_F29[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), [], false))}
          </>
        )}
        {tab === 'refl' && (
          <>
            <p className="hint">{t('f29.nb.reflLead')}</p>
            {table(['#', 'θi', 'θr', 'θi (°)', 'θr (°)'], nb.reflRows.map((row, i) => [
              i + 1,
              pick(`θi ${i + 1}`, row.iId, incid, `reflRows.${i}.iId`, (n, id) => { n.reflRows[i].iId = id; }),
              pick(`θr ${i + 1}`, row.rId, refl, `reflRows.${i}.rId`, (n, id) => { n.reflRows[i].rId = id; }),
              num(`θi escrito ${i + 1}`, row.thetaI, `reflRows.${i}.thetaI`, (n, v) => { n.reflRows[i].thetaI = v; }),
              num(`θr escrito ${i + 1}`, row.thetaR, `reflRows.${i}.thetaR`, (n, v) => { n.reflRows[i].thetaR = v; }),
            ]))}
          </>
        )}
        {tab === 'refr' && (
          <>
            <p className="hint">{t('f29.nb.refrLead')}</p>
            {table(['#', 'θi', 'θt', 'θi (°)', 'θt (°)', 'n'], nb.refrRows.map((row, i) => [
              i + 1,
              pick(`θi ${i + 1}`, row.iId, incid, `refrRows.${i}.iId`, (n, id) => { n.refrRows[i].iId = id; }),
              pick(`θt ${i + 1}`, row.tId, refr, `refrRows.${i}.tId`, (n, id) => { n.refrRows[i].tId = id; }),
              num(`θi escrito ${i + 1}`, row.thetaI, `refrRows.${i}.thetaI`, (n, v) => { n.refrRows[i].thetaI = v; }),
              num(`θt escrito ${i + 1}`, row.thetaT, `refrRows.${i}.thetaT`, (n, v) => { n.refrRows[i].thetaT = v; }),
              num(`n ${i + 1}`, row.n, `refrRows.${i}.n`, (n, v) => { n.refrRows[i].n = v; }),
            ]))}
          </>
        )}
        {tab === 'crit' && (
          <>
            <p className="hint">{t('f29.nb.critLead')}</p>
            {table([t('f29.nb.critReading'), 'θc (°)', 'n'], [[
              pick('θc', nb.critical.cId, crits, 'critical.cId', (n, id) => { n.critical.cId = id; }),
              num('θc escrito', nb.critical.thetaC, 'critical.thetaC', (n, v) => { n.critical.thetaC = v; }),
              num('n desde θc', nb.critical.n, 'critical.n', (n, v) => { n.critical.n = v; }),
            ]])}
            <h3>{t('f29.nb.fresnel')}</h3>
            <p className="hint">{t('f29.nb.fresnelLead')}</p>
            {table(['I₀', 'I_r', 'I_t', 'R', 'T'], [[
              pick('I0', nb.fresnel.i0Id, ints, 'fresnel.i0Id', (n, id) => { n.fresnel.i0Id = id; }),
              pick('Ir', nb.fresnel.irId, ints, 'fresnel.irId', (n, id) => { n.fresnel.irId = id; }),
              pick('It', nb.fresnel.itId, ints, 'fresnel.itId', (n, id) => { n.fresnel.itId = id; }),
              num('R', nb.fresnel.R, 'fresnel.R', (n, v) => { n.fresnel.R = v; }),
              num('T', nb.fresnel.T, 'fresnel.T', (n, v) => { n.fresnel.T = v; }),
            ]])}
          </>
        )}
        {tab === 'mirror' && (
          <>
            <p className="hint">{t('f29.nb.mirrorLead')}</p>
            {table(['#', t('f29.nb.posObj'), t('f29.nb.posMirror'), t('f29.nb.posScreen'), t('f29.nb.imgH'), 'd_o (cm)', 'd_i (cm)', 'f (cm)', 'm'], nb.mirrorRows.map((row, i) => [
              i + 1,
              pick(`objeto ${i + 1}`, row.oId, rails.filter((r) => r.target === 'object'), `mirrorRows.${i}.oId`, (n, id) => { n.mirrorRows[i].oId = id; }),
              pick(`espejo ${i + 1}`, row.mId, rails.filter((r) => r.target === 'mirror'), `mirrorRows.${i}.mId`, (n, id) => { n.mirrorRows[i].mId = id; }),
              pick(`pantalla ${i + 1}`, row.sId, rails.filter((r) => r.target === 'screen'), `mirrorRows.${i}.sId`, (n, id) => { n.mirrorRows[i].sId = id; }),
              pick(`imagen ${i + 1}`, row.hId, images, `mirrorRows.${i}.hId`, (n, id) => { n.mirrorRows[i].hId = id; }),
              num(`do ${i + 1}`, row.dObj, `mirrorRows.${i}.dObj`, (n, v) => { n.mirrorRows[i].dObj = v; }),
              num(`di ${i + 1}`, row.dImg, `mirrorRows.${i}.dImg`, (n, v) => { n.mirrorRows[i].dImg = v; }),
              num(`f ${i + 1}`, row.f, `mirrorRows.${i}.f`, (n, v) => { n.mirrorRows[i].f = v; }),
              num(`m ${i + 1}`, row.m, `mirrorRows.${i}.m`, (n, v) => { n.mirrorRows[i].m = v; }),
            ]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f29.nb.calcLead')}</p>
            {CALC_FIELDS_F29.map((k) => cell(`${t(`f29.nb.calc.${k}`)}${CALC_UNIT_OPTIONS_F29[k] || CALC_UNIT_F29[k] === '—' ? '' : ` (${CALC_UNIT_F29[k]})`}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F29.includes(k), CALC_UNIT_OPTIONS_F29[k]))}
            <h3>{t('f29.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F29], ['mcq2', MCQ2_OPTIONS_F29]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f29.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f29-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f29.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F29.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f29.nb.instrument')}</th><th>{t('f29.nb.value')}</th><th>{t('f29.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f29.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f29.flag.${f}`)).join(', ')}</td>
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
