import { useTranslation } from 'react-i18next';
import { useF25 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF25 } from '../../practices/practice-f25/expected-results';
import { notebookIssuesF25 } from '../../practices/practice-f25/rubric';
import { SIMULATED_ERRORS_F25, errKeyF25 } from '../../practices/practice-f25/error-scenarios';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F25-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF25({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF25((s) => s.evaluation);
  const rt = useF25((s) => s.runtime);
  const nb = useF25((s) => s.notebook);
  const start = useF25((s) => s.start);
  const setSettings = useF25((s) => s.setSettings);
  const backToIntro = useF25((s) => s.backToIntro);
  const attemptId = useF25((s) => s.attemptId);
  const settings = useF25((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF25(w, nb);
  const ec = expectedCalcF25(w, nb);
  // Verdad del motor: τ y L verdaderas del circuito de cada registro (establecimiento y extinción) y R total.
  const runs = w.runOrder.map((i) => w.runs[i]).filter(Boolean);
  const riseRun = runs.find((r) => r.trigger === 'rise' && r.setup.switchPos === 'charge');
  const tauTrue = riseRun?.setup.trueTau ?? NaN;
  const lTrue = riseRun?.setup.trueL ?? NaN;
  const rTrue = riseRun?.setup.trueRtot ?? NaN;
  const iInfTrue = riseRun ? riseRun.setup.supplyV / riseRun.setup.trueRtot : NaN;
  const committed = SIMULATED_ERRORS_F25.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF25(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f25.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f25.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f25.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f25.item.${i.key.replace('f25.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f25.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f25.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f25.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f25.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f25.review.qty')}</th><th>{t('f25.review.yours')}</th><th>{t('f25.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f25.review.rtot')}</td><td>{f(ec.rtot, 2)} Ω</td><td>{f(rTrue, 2)} Ω</td></tr>
                <tr><td>{t('f25.review.tau')}</td><td>{f(ec.tau * 1000, 2)} ± {f(ec.uTau * 1000, 2)} ms</td><td>{f(tauTrue * 1000, 2)} ms</td></tr>
                <tr><td>{t('f25.review.L')}</td><td>{f(ec.L, 3)} ± {f(ec.uL, 3)} H</td><td>{f(lTrue, 3)} H</td></tr>
                <tr><td>{t('f25.review.iInf')}</td><td>{f(ec.iInf, 3)} A</td><td>{f(iInfTrue, 3)} A</td></tr>
                <tr><td>{t('f25.review.U')}</td><td>{f(ec.U * 1000, 1)} ± {f(ec.uU * 1000, 1)} mJ</td><td>{f(0.5 * lTrue * iInfTrue * iInfTrue * 1000, 1)} mJ</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f25.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f25-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
