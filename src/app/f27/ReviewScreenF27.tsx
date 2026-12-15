import { useTranslation } from 'react-i18next';
import { useF27 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF27 } from '../../practices/practice-f27/expected-results';
import { notebookIssuesF27 } from '../../practices/practice-f27/rubric';
import { SIMULATED_ERRORS_F27, errKeyF27 } from '../../practices/practice-f27/error-scenarios';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F27-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF27({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF27((s) => s.evaluation);
  const rt = useF27((s) => s.runtime);
  const nb = useF27((s) => s.notebook);
  const start = useF27((s) => s.start);
  const setSettings = useF27((s) => s.setSettings);
  const backToIntro = useF27((s) => s.backToIntro);
  const attemptId = useF27((s) => s.attemptId);
  const settings = useF27((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF27(w, nb);
  const ec = expectedCalcF27(w, nb);
  // Verdad del motor: f₀, R, L y C verdaderos del lazo en el primer registro del barrido (montaje LC en serie).
  const runs = w.runOrder.map((i) => w.runs[i]).filter(Boolean);
  const sweepRun = runs.find((r) => r.setup.mode === 'sine' && Number.isFinite(r.setup.trueF0) && r.setup.trueF0 > 0);
  const f0True = sweepRun?.setup.trueF0 ?? NaN;
  const qTrue = sweepRun ? (2 * Math.PI * sweepRun.setup.trueF0 * sweepRun.setup.trueL) / sweepRun.setup.trueR : NaN;
  const stepRun = runs.find((r) => r.setup.mode === 'square' && Number.isFinite(r.setup.trueF0) && r.setup.trueF0 > 0);
  const qTrueStep = stepRun ? (2 * Math.PI * stepRun.setup.trueF0 * stepRun.setup.trueL) / stepRun.setup.trueR : NaN;
  const committed = SIMULATED_ERRORS_F27.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF27(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f27.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f27.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f27.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f27.item.${i.key.replace('f27.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f27.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f27.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f27.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f27.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f27.review.qty')}</th><th>{t('f27.review.yours')}</th><th>{t('f27.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f27.review.f0Pred')}</td><td>{f(ec.f0Pred, 1)} ± {f(ec.uF0Pred, 1)} Hz</td><td>{f(f0True, 1)} Hz</td></tr>
                <tr><td>{t('f27.review.f0Meas')}</td><td>{f(ec.f0Meas, 1)} ± {f(ec.uF0Meas, 1)} Hz</td><td>{f(f0True, 1)} Hz</td></tr>
                <tr><td>{t('f27.review.qBw')}</td><td>{f(ec.qBw, 2)}</td><td>{f(qTrue, 2)}</td></tr>
                <tr><td>{t('f27.review.qTh')}</td><td>{f(ec.qTh, 2)}</td><td>{f(qTrue, 2)}</td></tr>
                <tr><td>{t('f27.review.qTr')}</td><td>{f(ec.qTr, 2)}</td><td>{f(qTrueStep, 2)}</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f27.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f27-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
