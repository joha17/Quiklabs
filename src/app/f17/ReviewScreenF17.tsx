import { useTranslation } from 'react-i18next';
import { useF17 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF17 } from '../../practices/practice-f17/expected-results';
import { notebookIssuesF17 } from '../../practices/practice-f17/rubric';
import { SIMULATED_ERRORS_F17, errKeyF17 } from '../../practices/practice-f17/error-scenarios';
import { linearFit } from '../../simulation/models/f17/equations';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));
/** Notación científica con coma decimal (fuerzas en N, ke). */
const e = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toExponential(d).replace('.', ',').replace('e', '·10^').replace('+', ''));

/** Revisión: puntaje por componente, diagnóstico causal (errores F17-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF17({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF17((s) => s.evaluation);
  const rt = useF17((s) => s.runtime);
  const nb = useF17((s) => s.notebook);
  const start = useF17((s) => s.start);
  const setSettings = useF17((s) => s.setSettings);
  const backToIntro = useF17((s) => s.backToIntro);
  const attemptId = useF17((s) => s.attemptId);
  const settings = useF17((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF17(w, nb);
  const ec = expectedCalcF17(w, nb);
  // Verdad del motor: ke exacta, n = 2, y lo que correspondía a las lecturas que el estudiante usó (trueValue de cada una).
  const tv = (id: string | null) => (id && w.readings[id] ? w.readings[id].trueValue : NaN);
  const reps = nb.repeatIds.map(tv).filter(Number.isFinite);
  const F10True = reps.length ? reps.reduce((a, b) => a + Math.abs(b), 0) / reps.length / 1000 : NaN;
  const qT = nb.sup.qId && w.readings[nb.sup.qId] ? Math.abs(w.readings[nb.sup.qId].trueValue) * 1e-9 : NaN;
  const EnetTrue = Math.hypot(tv(nb.sup.three.fxId), tv(nb.sup.three.fyId)) / 1000 / qT;
  const axis = nb.map.vIds.map((id) => (id ? w.readings[id] : undefined)).filter((r): r is NonNullable<typeof r> => !!r && r.py === 17.5 && r.px !== null && r.px !== undefined);
  const fitTrue = axis.length >= 2 ? linearFit(axis.map((r) => r.px! / 100), axis.map((r) => r.trueValue)) : null;
  const EpaperTrue = fitTrue ? Math.abs(fitTrue.b) : NaN;
  const committed = SIMULATED_ERRORS_F17.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF17(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f17.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f17.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
          </div>
          <span style={{ flex: 1 }} />
          <div style={{ textAlign: 'right' }}>
            <div className="label">{t('review.total')}</div>
            <div className="score-big">{pct(ev.total)}</div>
          </div>
        </section>

        <section className="panel">
          <h2>{t('review.components')}</h2>
          {ev.components.map((c) => (
            <div key={c.id} className="comp">
              <strong>{t(`f17.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f17.item.${i.key.replace('f17.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          ))}
          {ev.needsTeacherReview.length > 0 && <p className="hint">{t('p3.review.teacher', { n: ev.needsTeacherReview.length })}</p>}
        </section>

        <section className="panel">
          <h2>{t('review.feedback')}</h2>
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f17.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f17.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f17.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f17.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f17.review.qty')}</th><th>{t('f17.review.yours')}</th><th>{t('f17.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f17.review.kExp')}</td><td>{e(ec.kExp, 4)} ± {e(ec.uKExp, 2)} N·m²/C²</td><td>{e(w.params.ke, 5)} N·m²/C²</td></tr>
                <tr><td>{t('f17.review.nExp')}</td><td>{f(ec.nExp, 3)}</td><td>2</td></tr>
                <tr><td>{t('f17.review.F10')}</td><td>{e(ec.F10, 4)} ± {e(ec.uF10, 2)} N</td><td>{e(F10True, 4)} N</td></tr>
                <tr><td>{t('f17.review.Enet')}</td><td>{f(ec.Enet, 0)} ± {f(ec.uEnet, 0)} N/C</td><td>{f(EnetTrue, 0)} N/C</td></tr>
                <tr><td>{t('f17.review.Epaper')}</td><td>{f(ec.Epaper, 2)} ± {f(ec.uEpaper, 2)} V/m</td><td>{f(EpaperTrue, 2)} V/m</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f17.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f17-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
