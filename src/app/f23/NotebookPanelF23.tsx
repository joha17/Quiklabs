import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF23 } from './store';
import {
  CALC_FIELDS_F23, CALC_UNIT_F23, CALC_WITH_U_F23, COMPARE_KINDS_F23, INSTRUMENTS_F23, MCQ1_OPTIONS_F23, MCQ2_OPTIONS_F23, QUESTIONS_F23, SETUP_FIELDS_F23,
  SIGNS_F23, type Entry, type F23Notebook, type TrialRow,
} from '../../practices/practice-f23/notebook';
import type { F23World, ReadingF23 } from '../../simulation/f23-world/types';
import { downloadJson } from '../persistence';

type Tab = 'setup' | 'nominal' | 'compare' | 'lenz' | 'calc' | 'analysis' | 'readings';
const TABS: Tab[] = ['setup', 'nominal', 'compare', 'lenz', 'calc', 'analysis', 'readings'];

const fmt = (v: number | null | undefined, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const decOf = (r: ReadingF23) => Math.max(0, Math.round(-Math.log10(r.resolution) + 0.01));
const warnOf = (r: ReadingF23) => (r.qualityFlags.length ? ' ⚠' : '');
const readingsOf = (w: F23World) => w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
const AT: Record<string, string> = { coil: 'en la bobina', in: 'a la entrada', out: 'a la salida' };
/** Lo que muestra una lectura en las listas: el valor con lo que se midió (registro, lóbulo, signo, marca, bobina). */
const showOf = (r: ReadingF23) => {
  const parts: string[] = [`${fmt(r.value, r.kind === 'energy' ? 6 : decOf(r))} ${r.unit}`];
  if (r.kind === 'peak') parts.push(`registro ${r.run} · pico ${(r.sign ?? 1) > 0 ? '+' : '−'}`);
  else if (r.kind === 'area') parts.push(`registro ${r.run} · lóbulo ${r.lobe}`);
  else if (r.kind === 'speed') parts.push(`registro ${r.run} · ${AT[r.at ?? 'coil'] ?? r.at}`);
  else if (r.kind === 'energy') parts.push(`registro ${r.run} · entre marcas`);
  else if (r.kind === 'resistance' && r.target) parts.push(`bobina ${String(r.target).slice(-1)}`);
  return parts.join(' · ');
};

/**
 * Libreta digital de F23: cada dato bruto (resistencias, rapideces, picos, áreas de los lóbulos y ∫V² dt) se importa
 * de una lectura con su id; k, los cocientes, las corrientes, las energías y las incertidumbres los escribe el
 * estudiante. La libreta no calcula.
 */
export function NotebookPanelF23() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('setup');
  const nb = useF23((s) => s.notebook);
  const setNb = useF23((s) => s.setNotebook);
  const toggle = useF23((s) => s.toggleNotebook);
  const savedAt = useF23((s) => s.savedAt);
  useF23((s) => s.version);
  const rt = useF23((s) => s.runtime);
  const attemptId = useF23((s) => s.attemptId);
  const wanted = useF23((s) => s.notebookTab);
  useEffect(() => {
    if (wanted && (TABS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, [wanted]);
  if (!rt) return null;
  const w = rt.world;
  const all = readingsOf(w);
  const of = (pred: (r: ReadingF23) => boolean) => all.filter(pred);
  const label = (r: ReadingF23) => `${r.id} · ${showOf(r)}${warnOf(r)}`;

  const cell = (lab: string, e: Entry, path: string, set: (n: F23Notebook, patch: Partial<Entry>) => void, opts: ReadingF23[] = [], withU = true) => (
    <div className="cell" key={path}>
      <span className="label">{lab}</span>
      <input aria-label={lab} type="text" inputMode="decimal" value={e.value} onChange={(ev) => setNb((n) => set(n, { value: ev.target.value, readingId: null }), path, e.value, ev.target.value)} />
      {withU && <input aria-label={`± ${lab}`} className="u" type="text" inputMode="decimal" value={e.uncertainty} placeholder="±" onChange={(ev) => setNb((n) => set(n, { uncertainty: ev.target.value }), `${path}.u`, e.uncertainty, ev.target.value)} />}
      {opts.length > 0 && (
        <select aria-label={`${t('f23.nb.import')} — ${lab}`} value={e.readingId ?? ''} onChange={(ev) => {
          const r = opts.find((x) => x.id === ev.target.value);
          if (r) setNb((n) => set(n, { value: fmt(r.value, decOf(r)), readingId: r.id }), path, e.value, fmt(r.value, decOf(r)));
        }}>
          <option value="">📥</option>
          {opts.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
      )}
      {e.readingId && <span className="hint" title={t('f23.nb.imported')}>🔗 {e.readingId}</span>}
    </div>
  );
  const text = (path: string, value: string, set: (n: F23Notebook, v: string) => void, area = true) => {
    const idf = `f23-${path}`;
    const on = (v: string) => setNb((n) => set(n, v), path, value, v);
    return (
      <div className="field" key={path}>
        <label htmlFor={idf}>{t(`f23.nb.f.${path}`)}</label>
        {area ? <textarea id={idf} value={value} onChange={(e) => on(e.target.value)} /> : <input id={idf} type="text" value={value} onChange={(e) => on(e.target.value)} />}
      </div>
    );
  };
  const pick = (aria: string, value: string | null, opts: ReadingF23[], path: string, set: (n: F23Notebook, id: string | null) => void, show: (r: ReadingF23) => string = label) => (
    <select aria-label={aria} value={value ?? ''} onChange={(e) => setNb((n) => set(n, e.target.value || null), path, value ?? '', e.target.value)}>
      <option value="">{t('nb.choose')}</option>
      {opts.map((r) => <option key={r.id} value={r.id}>{show(r)}</option>)}
    </select>
  );
  const num = (aria: string, value: string, path: string, set: (n: F23Notebook, v: string) => void) => (
    <input aria-label={aria} inputMode="decimal" value={value} onChange={(e) => setNb((n) => set(n, e.target.value), path, value, e.target.value)} />
  );

  const kind = (k: ReadingF23['kind']) => of((r) => r.kind === k);
  const resist = kind('resistance');
  const speeds = kind('speed');
  const coilSpeeds = speeds.filter((r) => r.at === 'coil');
  const gateSpeeds = speeds.filter((r) => r.at !== 'coil');
  const peaks = kind('peak');
  const areas = kind('area');
  const energies = kind('energy');
  const trialCells = (row: TrialRow, base: string, label: string, set: (n: F23Notebook) => TrialRow) => [
    pick(`v ${label}`, row.speedId, coilSpeeds, `${base}.speedId`, (n, id) => { set(n).speedId = id; }),
    pick(`ε+ ${label}`, row.maxId, peaks.filter((r) => (r.sign ?? 1) > 0), `${base}.maxId`, (n, id) => { set(n).maxId = id; }),
    pick(`ε− ${label}`, row.minId, peaks.filter((r) => (r.sign ?? 1) < 0), `${base}.minId`, (n, id) => { set(n).minId = id; }),
    pick(`Λ ${label}`, row.areaId, areas, `${base}.areaId`, (n, id) => { set(n).areaId = id; }),
    num(`k ${label}`, row.k, `${base}.k`, (n, v) => { set(n).k = v; }),
  ];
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
        <button className="btn small ghost" aria-label={t('review.export')} onClick={() => downloadJson(`libreta-f23-${attemptId}.json`, { attemptId, notebook: nb, readings: w.readings })}>⬇</button>
        <button className="btn small ghost" onClick={toggle} aria-label={t('common.close')}>×</button>
      </div>
      <div className="drawer-body">
        <div className="tabs" role="tablist">
          {TABS.map((k) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`f23.nb.tab.${k}`)}</button>)}
        </div>
        {savedAt && <span className="hint">{t('nb.saved', { time: new Date(savedAt).toLocaleTimeString() })}</span>}
        {tab === 'setup' && (
          <>
            <h3>{t('f23.nb.hypothesis')}</h3>
            {text('hypothesis.question', nb.hypothesis.question, (n, v) => { n.hypothesis.question = v; })}
            {text('hypothesis.prediction', nb.hypothesis.prediction, (n, v) => { n.hypothesis.prediction = v; })}
            <fieldset className="field">
              <legend>{t('f23.nb.sign')}</legend>
              {SIGNS_F23.map((m) => (
                <label key={m} style={{ display: 'block' }}>
                  <input type="radio" name="f23-sign" value={m} checked={nb.hypothesis.sign === m} onChange={() => setNb((n) => { n.hypothesis.sign = m; }, 'hypothesis.sign', nb.hypothesis.sign, m)} /> {t(`f23.nb.signOpt.${m}`)}
                </label>
              ))}
            </fieldset>
            <h3>{t('f23.nb.instruments')}</h3>
            <div className="table-scroll">
              <table className="data">
                <thead><tr><th>{t('f23.nb.instrument')}</th><th>{t('f23.nb.resolution')}</th><th>u<sub>B</sub></th><th>{t('f23.nb.status')}</th></tr></thead>
                <tbody>
                  {INSTRUMENTS_F23.map((k) => {
                    const r = nb.instruments[k];
                    const upd = (f: 'resolution' | 'uncertainty' | 'status', v: string) => setNb((n) => { n.instruments[k][f] = v; }, `instruments.${k}.${f}`, r[f], v);
                    return (
                      <tr key={k}>
                        <td>{t(`f23.nb.inst.${k}`)}</td>
                        <td><input aria-label={`${t(`f23.nb.inst.${k}`)} ${t('f23.nb.resolution')}`} value={r.resolution} onChange={(e) => upd('resolution', e.target.value)} /></td>
                        <td><input aria-label={`${t(`f23.nb.inst.${k}`)} uB`} value={r.uncertainty} onChange={(e) => upd('uncertainty', e.target.value)} /></td>
                        <td>
                          <select aria-label={`${t(`f23.nb.inst.${k}`)} ${t('f23.nb.status')}`} value={r.status} onChange={(e) => upd('status', e.target.value)}>
                            <option value="">—</option>
                            {['verified', 'hypothetical', 'pending'].map((s) => <option key={s} value={s}>{t(`f23.nb.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3>{t('f23.nb.setup')}</h3>
            <p className="hint">{t('f23.nb.setupLead')}</p>
            {SETUP_FIELDS_F23.map((k) => (
              <div className="cell" key={k}>
                <span className="label">{t(`f23.nb.setupF.${k}`)}</span>
                <input aria-label={t(`f23.nb.setupF.${k}`)} type="text" inputMode="decimal" value={nb.setup[k].value} onChange={(ev) => setNb((n) => { n.setup[k].value = ev.target.value; }, `setup.${k}`, nb.setup[k].value, ev.target.value)} />
                <input aria-label={`${t(`f23.nb.setupF.${k}`)} — ${t('f23.nb.unit')}`} className="u" type="text" value={nb.setup[k].unit ?? ''} placeholder={t('f23.nb.unit')} onChange={(ev) => setNb((n) => { n.setup[k].unit = ev.target.value; }, `setup.${k}.unit`, nb.setup[k].unit ?? '', ev.target.value)} />
              </div>
            ))}
          </>
        )}
        {tab === 'nominal' && (
          <>
            <p className="hint">{t('f23.nb.nominalLead')}</p>
            {table([t('f23.nb.resistA'), t('f23.nb.resistB')], [[
              pick('R A', nb.resist.aId, resist, 'resist.aId', (n, id) => { n.resist.aId = id; }),
              pick('R B', nb.resist.bId, resist, 'resist.bId', (n, id) => { n.resist.bId = id; }),
            ]])}
            {table(['#', t('f23.nb.speed'), t('f23.nb.peakMax'), t('f23.nb.peakMin'), t('f23.nb.area'), 'k (V·s/m)'], nb.nominal.map((row, i) => [
              i + 1, ...trialCells(row, `nominal.${i}`, String(i + 1), (n) => n.nominal[i]),
            ]))}
          </>
        )}
        {tab === 'compare' && (
          <>
            <p className="hint">{t('f23.nb.compareLead')}</p>
            {table(['', t('f23.nb.speed'), t('f23.nb.peakMax'), t('f23.nb.peakMin'), t('f23.nb.area'), 'k (V·s/m)'], COMPARE_KINDS_F23.map((k) => [
              t(`f23.nb.cmp.${k}`), ...trialCells(nb.compare[k], `compare.${k}`, k, (n) => n.compare[k]),
            ]))}
            {table(['', t('f23.nb.expected'), t('f23.nb.measured')], COMPARE_KINDS_F23.map((k) => [
              t(`f23.nb.cmpRatio.${k}`),
              num(`${k} esperado`, nb.compare[k].expected, `compare.${k}.expected`, (n, v) => { n.compare[k].expected = v; }),
              num(`${k} medido`, nb.compare[k].measured, `compare.${k}.measured`, (n, v) => { n.compare[k].measured = v; }),
            ]))}
          </>
        )}
        {tab === 'lenz' && (
          <>
            <p className="hint">{t('f23.nb.lenzLead')}</p>
            {table(['', t('f23.nb.vIn'), t('f23.nb.vOut'), t('f23.nb.iMax'), 'ΔK (J)'], [
              [t('f23.nb.open'),
                pick('v entrada abierta', nb.lenz.openInId, gateSpeeds, 'lenz.openInId', (n, id) => { n.lenz.openInId = id; }),
                pick('v salida abierta', nb.lenz.openOutId, gateSpeeds, 'lenz.openOutId', (n, id) => { n.lenz.openOutId = id; }),
                num('i abierta', nb.lenz.iOpen, 'lenz.iOpen', (n, v) => { n.lenz.iOpen = v; }),
                num('ΔK abierta', nb.lenz.dKopen, 'lenz.dKopen', (n, v) => { n.lenz.dKopen = v; })],
              [t('f23.nb.loaded'),
                pick('v entrada con carga', nb.lenz.loadInId, gateSpeeds, 'lenz.loadInId', (n, id) => { n.lenz.loadInId = id; }),
                pick('v salida con carga', nb.lenz.loadOutId, gateSpeeds, 'lenz.loadOutId', (n, id) => { n.lenz.loadOutId = id; }),
                num('i con carga', nb.lenz.iLoad, 'lenz.iLoad', (n, v) => { n.lenz.iLoad = v; }),
                num('ΔK con carga', nb.lenz.dKload, 'lenz.dKload', (n, v) => { n.lenz.dKload = v; })],
            ])}
            {table(['∫V² dt', t('f23.nb.wMag'), t('f23.nb.eEl')], [[
              pick('∫V²', nb.lenz.energyId, energies, 'lenz.energyId', (n, id) => { n.lenz.energyId = id; }),
              num('W magnética', nb.lenz.wMag, 'lenz.wMag', (n, v) => { n.lenz.wMag = v; }),
              num('E eléctrica', nb.lenz.eEl, 'lenz.eEl', (n, v) => { n.lenz.eEl = v; }),
            ]])}
          </>
        )}
        {tab === 'calc' && (
          <>
            <p className="hint">{t('f23.nb.calcLead')}</p>
            {CALC_FIELDS_F23.map((k) => cell(`${t(`f23.nb.calc.${k}`)}${CALC_UNIT_F23[k] !== '—' ? ` (${CALC_UNIT_F23[k]})` : ''}`, nb.calc[k], `calc.${k}`, (n, p) => Object.assign(n.calc[k], p), [], CALC_WITH_U_F23.includes(k)))}
            <h3>{t('f23.nb.contrast')}</h3>
            {text('contrastText', nb.contrastText, (n, v) => { n.contrastText = v; })}
          </>
        )}
        {tab === 'analysis' && (
          <>
            {([['mcq1', MCQ1_OPTIONS_F23], ['mcq2', MCQ2_OPTIONS_F23]] as const).map(([key, opts]) => (
              <fieldset className="field" key={key}>
                <legend>{t(`f23.nb.${key}`)}</legend>
                {opts.map((m) => (
                  <label key={m} style={{ display: 'block' }}>
                    <input type="radio" name={`f23-${key}`} value={m} checked={nb[key] === m} onChange={() => setNb((n) => { n[key] = m; }, key, nb[key], m)} /> {t(`f23.nb.${key}Opt.${m}`)}
                  </label>
                ))}
              </fieldset>
            ))}
            {QUESTIONS_F23.map((q) => text(`analysis.${q}`, nb.analysis[q], (n, v) => { n.analysis[q] = v; }))}
            {text('closure', nb.closure, (n, v) => { n.closure = v; })}
          </>
        )}
        {tab === 'readings' && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>id</th><th>{t('f23.nb.instrument')}</th><th>{t('f23.nb.value')}</th><th>{t('f23.nb.flags')}</th></tr></thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{t(`f23.obj.${r.instrumentId}`)}</td>
                    <td>{showOf(r)}</td>
                    <td>{r.qualityFlags.map((f) => t(`f23.flag.${f}`)).join(', ')}</td>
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
