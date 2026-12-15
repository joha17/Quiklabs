import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF28 } from './store';
import {
  CALC_FIELDS_F28, CALC_UNIT_F28, CALC_WITH_U_F28, FILTER_COLORS_F28, INSTRUMENTS_F28, LINE_CHOICES_F28, MCQ1_OPTIONS_F28, MCQ2_OPTIONS_F28, QUESTIONS_F28, SETUP_FIELDS_F28,
  SETUP_UNIT_F28, UNITS_F28, type Entry, type F28Notebook,
} from '../../practices/practice-f28/notebook';
import type { F28World, ReadingF28 } from '../../simulation/f28-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'calib' | 'distance' | 'optics' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'calib', 'distance', 'optics', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF28) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF28) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F28World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (cuentas, rango, posición, aro). */
const showOf = (r: ReadingF28) => {
  const parts: string[] = [`${fmt(r.value, decOf(r))} ${r.unit}`];
  if (r.kind === 'angle') parts.push(`${typeof r.aux === 'number' ? r.aux : '—'} cuentas · ${r.target === 'hg' ? 'Hg' : r.target === 'fiber' ? 'Sol' : 'sin fuente'}`);
  else if (r.kind === 'light') parts.push(`rango ${r.aux} · índice ${fmt(r.setup?.sensorCm, 1)} cm${r.setup?.lampOn ? '' : ' · lámpara apagada'}`);
  else if (r.kind === 'ruler') parts.push(r.target === 'sensor' ? 'índice del sensor' : r.target === 'filament' ? 'filamento' : 'carcasa');
  else if (r.kind === 'ring') parts.push(r.instrumentId === 'pol1' ? 'polarizador' : 'analizador');
  return parts.join(' · ');
};

/**
 * Libreta digital de F28: cada dato bruto (ángulos del codificador, posiciones en la regla del riel, lecturas del
 * luxómetro o del radiómetro, aro del analizador) se importa de una lectura con su id; d, λ, el orden, la línea, r, E
 * neta, los cocientes, la eficacia y las incertidumbres los escribe el estudiante. La libreta no calcula.
 */
export function NotebookPanelF28() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF28((s) => s.notebook);
  const setNb = useF28((s) => s.setNotebook);
  const toggle = useF28((s) => s.toggleNotebook);
  const savedAt = useF28((s) => s.savedAt);
  useF28((s) => s.version);
  const rt = useF28((s) => s.runtime);
  const attemptId = useF28((s) => s.attemptId);
  const wanted = useF28((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF28) => boolean) => all.filter(pred);
  const label = (r: ReadingF28) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F28Notebook, patch: Partial<Entry>) => void, opts: ReadingF28[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f28.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f28.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F28Notebook, v: string) => void, area = true) => {
    const idf = `f28-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f28.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF28[], path: string, set: (n: F28Notebook, id: string | null) => void, show: (r: ReadingF28) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F28Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF28['kind']) => of((r) => r.kind === k);
  const angles = kind('angle');
  const lights = kind('light');
  const rulers = kind('ruler');
  const rings = kind('ring');
  const sel = (aria: string, value: string, opts: readonly string[], path: string, set: (n: F28Notebook, v: string) => void, word: (x: string) => string) => (
    <select aria-label={aria} value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((x) => <option key={x} value={x}>{word(x)}</option>)}
    </select>
  );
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f28-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f28.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f28.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <h3>{t('f28.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f28.nb.instrument')}</th><th>{t('f28.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f28.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F28.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f28.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f28.nb.inst.${k}`)} ${t('f28.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f28.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f28.nb.inst.${k}`)} ${t('f28.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f28.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f28.nb.setup')}</h3>
            {SETUP_FIELDS_F28.map((k) => cell(`${t(`f28.nb.setupF.${k}`)} (${SETUP_UNIT_F28[k]})`, nb.setup[k], `setup.${k}`, (n, p) => Object.assign(n.setup[k], p), [], false))}
          </>
        )}
        {tab === 'calib' && (
          <>
            <p className="hint">{t('f28.nb.calibLead')}</p>
            {table(['+1 (1)', '+1 (2)', '+1 (3)', '−1', 'd (µm)'], [[
              ...[0, 1, 2].map((i) => pick(`+1 ${i + 1}`, nb.calib.plusIds[i], angles, `calib.plusIds.${i}`, (n, id) => { n.calib.plusIds[i] = id; })),
              pick('−1', nb.calib.minusId, angles, 'calib.minusId', (n, id) => { n.calib.minusId = id; }),
              num('d', nb.calib.d, 'calib.d', (n, v) => { n.calib.d = v; }),
            ]])}
            <p className="hint">{t('f28.nb.linesLead')}</p>
            {table(['#', 'θ', 'm', t('f28.nb.line'), 'λ (nm)'], nb.lineRows.map((row, i) => [
              i + 1,
              pick(`θ ${i + 1}`, row.aId, angles, `lineRows.${i}.aId`, (n, id) => { n.lineRows[i].aId = id; }),
              num(`m ${i + 1}`, row.order, `lineRows.${i}.order`, (n, v) => { n.lineRows[i].order = v; }),
              sel(`${t('f28.nb.line')} ${i + 1}`, row.line, LINE_CHOICES_F28, `lineRows.${i}.line`, (n, v) => { n.lineRows[i].line = v; }, (x) => t(`f28.line.${x}`)),
              num(`λ ${i + 1}`, row.lambda, `lineRows.${i}.lambda`, (n, v) => { n.lineRows[i].lambda = v; }),
            ]))}
          </>
        )}
        {tab === 'distance' && (
          <>
            <p className="hint">{t('f28.nb.distLead')}</p>
            {table([t('f28.nb.background'), t('f28.nb.unit')], [[
              pick('bg', nb.bgId, lights, 'bgId', (n, id) => { n.bgId = id; }),
              sel(t('f28.nb.unit'), nb.unit, UNITS_F28, 'unit', (n, v) => { n.unit = v; }, (x) => x),
            ]])}
            {table(['#', t('f28.nb.index'), t('f28.nb.origin'), 'E', t('f28.nb.range'), 'r (m)', t('f28.nb.eNet')], nb.distRows.map((row, i) => [
              i + 1,
              pick(`x ${i + 1}`, row.xId, rulers, `distRows.${i}.xId`, (n, id) => { n.distRows[i].xId = id; }),
              pick(`o ${i + 1}`, row.oId, rulers, `distRows.${i}.oId`, (n, id) => { n.distRows[i].oId = id; }),
              pick(`E ${i + 1}`, row.eId, lights, `distRows.${i}.eId`, (n, id) => { n.distRows[i].eId = id; }),
              num(`rango ${i + 1}`, row.range, `distRows.${i}.range`, (n, v) => { n.distRows[i].range = v; }),
              num(`r ${i + 1}`, row.r, `distRows.${i}.r`, (n, v) => { n.distRows[i].r = v; }),
              num(`E neta ${i + 1}`, row.e, `distRows.${i}.e`, (n, v) => { n.distRows[i].e = v; }),
            ]))}
            <p className="hint">{t('f28.nb.panelLead')}</p>
            {table(['#', t('f28.nb.index'), 'E', 'r (m)', t('f28.nb.eNet')], nb.panelRows.map((row, i) => [
              i + 1,
              pick(`xp ${i + 1}`, row.xId, rulers, `panelRows.${i}.xId`, (n, id) => { n.panelRows[i].xId = id; }),
              pick(`Ep ${i + 1}`, row.eId, lights, `panelRows.${i}.eId`, (n, id) => { n.panelRows[i].eId = id; }),
              num(`rp ${i + 1}`, row.r, `panelRows.${i}.r`, (n, v) => { n.panelRows[i].r = v; }),
              num(`Ep neta ${i + 1}`, row.e, `panelRows.${i}.e`, (n, v) => { n.panelRows[i].e = v; }),
            ]))}
          </>
        )}
        {tab === 'optics' && (
          <>
            <p className="hint">{t('f28.nb.irrLead')}</p>
            {table(['Eₑ (W/m²)', 'E (lx)', 'K (lm/W)'], [[
              pick('Ee', nb.irr.eeId, lights, 'irr.eeId', (n, id) => { n.irr.eeId = id; }),
              pick('Elx', nb.irr.lxId, lights, 'irr.lxId', (n, id) => { n.irr.lxId = id; }),
              num('K', nb.irr.K, 'irr.K', (n, v) => { n.irr.K = v; }),
            ]])}
            <p className="hint">{t('f28.nb.malusLead')}</p>
            {table(['#', t('f28.nb.ring'), 'E', t('f28.nb.ratio')], nb.malusRows.map((row, i) => [
              i + 1,
              pick(`aro ${i + 1}`, row.ringId, rings, `malusRows.${i}.ringId`, (n, id) => { n.malusRows[i].ringId = id; }),
              pick(`Em ${i + 1}`, row.eId, lights, `malusRows.${i}.eId`, (n, id) => { n.malusRows[i].eId = id; }),
              num(`cociente ${i + 1}`, row.ratio, `malusRows.${i}.ratio`, (n, v) => { n.malusRows[i].ratio = v; }),
            ]))}
            <p className="hint">{t('f28.nb.filterLead')}</p>
            {table(['#', t('f28.nb.color'), 'E', 'T'], nb.filterRows.map((row, i) => [
              i + 1,
              sel(`${t('f28.nb.color')} ${i + 1}`, row.color, FILTER_COLORS_F28, `filterRows.${i}.color`, (n, v) => { n.filterRows[i].color = v; }, (x) => t(`f28.word.${x}`)),
              pick(`Ef ${i + 1}`, row.eId, lights, `filterRows.${i}.eId`, (n, id) => { n.filterRows[i].eId = id; }),
              num(`T ${i + 1}`, row.T, `filterRows.${i}.T`, (n, v) => { n.filterRows[i].T = v; }),
            ]))}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f28.nb.calcLead')}</p>
            {CALC_FIELDS_F28.map((k) => cell(`${t(`f28.nb.calc.${k}`)}${CALC_UNIT_F28[k] ? ` (${CALC_UNIT_F28[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F28.includes(k)))}
            <h3>{t('f28.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F28], ['mcq2', MCQ2_OPTIONS_F28]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f28.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f28-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f28.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F28.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f28.nb.instrument')}</th><th>{t('f28.nb.value')}</th><th>{t('f28.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f28.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f28.flag.${f}`)).join(', ')}</td>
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
