import { useTranslation } from 'react-i18next';
import { useF30 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF30 } from '../../practices/practice-f30/expected-results';
import { notebookIssuesF30 } from '../../practices/practice-f30/rubric';
import { SIMULATED_ERRORS_F30, errKeyF30 } from '../../practices/practice-f30/error-scenarios';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F30-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF30({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF30((s) => s.evaluation);
  const rt = useF30((s) => s.runtime);
  const nb = useF30((s) => s.notebook);
  const start = useF30((s) => s.start);
  const setSettings = useF30((s) => s.setSettings);
  const backToIntro = useF30((s) => s.backToIntro);
  const attemptId = useF30((s) => s.attemptId);
  const settings = useF30((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF30(w, nb);
  const ec = expectedCalcF30(w, nb);
  // Verdad del motor: a, d, λ y N_F de la configuración de cada barrido.
  const setups = w.runOrder.map((i) => w.runs[i]?.setup).filter(Boolean);
  const singles = setups.filter((s) => s.module === 'single');
  const doubles = setups.filter((s) => s.module === 'double');
  const a1True = singles.length ? singles[0].trueA : NaN;
  const a2True = singles.length > 1 ? singles[singles.length - 1].trueA : NaN;
  const p1 = doubles.find((s) => s.pair === 0);
  const p2 = doubles.find((s) => s.pair === 1);
  const dP1True = p1 ? p1.trueDsep : NaN;
  const dP2True = p2 ? p2.trueDsep : NaN;
  const slopeTrue = p1 ? (p1.trueLambda / p1.trueDsep) * 1000 : NaN;
  const green = doubles.find((s) => s.pair === 0 && s.source === 'green');
  const red = doubles.find((s) => s.pair === 0 && s.source === 'red');
  const lambdaRatioTrue = green && red ? green.trueLambda / red.trueLambda : NaN;
  const fresnelTrue = setups.length ? Math.max(...setups.map((s) => s.fresnelN)) : NaN;
  const committed = SIMULATED_ERRORS_F30.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF30(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f30.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f30.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f30.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f30.item.${i.key.replace('f30.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f30.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f30.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f30.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f30.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f30.review.qty')}</th><th>{t('f30.review.yours')}</th><th>{t('f30.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f30.review.a1')}</td><td>{f(ec.a1 * 1000, 4)} ± {f(ec.uA1 * 1000, 4)} mm</td><td>{f(a1True * 1000, 4)} mm</td></tr>
                <tr><td>{t('f30.review.a2')}</td><td>{f(ec.a2 * 1000, 4)} mm</td><td>{f(a2True * 1000, 4)} mm</td></tr>
                <tr><td>{t('f30.review.dP1')}</td><td>{f(ec.dP1 * 1000, 4)} ± {f(ec.uDP1 * 1000, 4)} mm</td><td>{f(dP1True * 1000, 4)} mm</td></tr>
                <tr><td>{t('f30.review.dP2')}</td><td>{f(ec.dP2 * 1000, 4)} mm</td><td>{f(dP2True * 1000, 4)} mm</td></tr>
                <tr><td>{t('f30.review.slope')}</td><td>{f(ec.slope, 3)} ± {f(ec.uSlope, 3)} mm/m</td><td>{f(slopeTrue, 3)} mm/m</td></tr>
                <tr><td>{t('f30.review.dFit')}</td><td>{f(ec.dFit * 1000, 4)} ± {f(ec.uDFit * 1000, 4)} mm</td><td>{f(dP1True * 1000, 4)} mm</td></tr>
                <tr><td>{t('f30.review.lambdaRatio')}</td><td>{f(ec.lambdaRatio, 4)}</td><td>{f(lambdaRatioTrue, 4)}</td></tr>
                <tr><td>{t('f30.review.fresnel')}</td><td>{f(ec.fresnel, 4)}</td><td>{f(fresnelTrue, 4)}</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f30.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f30-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
