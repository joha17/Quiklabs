import { useTranslation } from 'react-i18next';
import { useF15 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF15 } from '../../practices/practice-f15/expected-results';
import { notebookIssuesF15 } from '../../practices/practice-f15/rubric';
import { SIMULATED_ERRORS_F15, errKeyF15 } from '../../practices/practice-f15/error-scenarios';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F15-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF15({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF15((s) => s.evaluation);
  const rt = useF15((s) => s.runtime);
  const nb = useF15((s) => s.notebook);
  const start = useF15((s) => s.start);
  const setSettings = useF15((s) => s.setSettings);
  const backToIntro = useF15((s) => s.backToIntro);
  const attemptId = useF15((s) => s.attemptId);
  const settings = useF15((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF15(w, nb);
  const ec = expectedCalcF15(w, nb);
  // Verdad del motor: μ real de la cuerda puesta, v, c y f_pulsación de los registros (configuración de cada uno).
  const runs = w.runOrder.map((i) => w.runs[i]).filter(Boolean);
  const last = (input: string) => [...runs].reverse().find((r) => r.input === input)?.setup;
  const muTrue = w.muTrue[w.string.type];
  const vTrue = last('string')?.trueV ?? NaN;
  const tubeRuns = runs.filter((r) => r.input === 'tube').map((r) => r.setup);
  const cTrue = tubeRuns.length ? tubeRuns[0].trueC : NaN;
  const cHot = tubeRuns.length > 1 ? tubeRuns[tubeRuns.length - 1] : null;
  const dcdTTrue = cHot && cHot.airC !== tubeRuns[0].airC ? (cHot.trueC - tubeRuns[0].trueC) / (cHot.airC - tubeRuns[0].airC) : NaN;
  const fr = last('forks');
  const fBeatTrue = fr ? Math.abs(fr.trueF1 - fr.trueF2) : NaN;
  const committed = SIMULATED_ERRORS_F15.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF15(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f15.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f15.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f15.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f15.item.${i.key.replace('f15.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f15.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f15.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f15.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f15.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f15.review.qty')}</th><th>{t('f15.review.yours')}</th><th>{t('f15.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f15.review.mu')}</td><td>{f(ec.mu * 1000, 3)} ± {f(ec.uMu * 1000, 3)} g/m</td><td>{f(muTrue * 1000, 3)} g/m</td></tr>
                <tr><td>{t('f15.review.v')}</td><td>{f(ec.v, 1)} ± {f(ec.uV, 1)} m/s</td><td>{f(vTrue, 1)} m/s</td></tr>
                <tr><td>{t('f15.review.vStand')}</td><td>{f(ec.vStand, 1)} m/s</td><td>{f(vTrue, 1)} m/s</td></tr>
                <tr><td>{t('f15.review.c')}</td><td>{f(ec.c, 1)} ± {f(ec.uC, 1)} m/s</td><td>{f(cTrue, 1)} m/s</td></tr>
                <tr><td>{t('f15.review.dcdT')}</td><td>{f(ec.dcdT, 3)} m/(s·°C)</td><td>{f(dcdTTrue, 3)} m/(s·°C)</td></tr>
                <tr><td>{t('f15.review.fBeat')}</td><td>{f(ec.fBeat, 2)} ± {f(ec.uFBeat, 2)} Hz</td><td>{f(fBeatTrue, 2)} Hz</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f15.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f15-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
