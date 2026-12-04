import { useTranslation } from 'react-i18next';
import { useF13 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF13 } from '../../practices/practice-f13/expected-results';
import { notebookIssuesF13 } from '../../practices/practice-f13/rubric';
import { SIMULATED_ERRORS_F13, errKeyF13 } from '../../practices/practice-f13/error-scenarios';
import { pendulumPeriod, rad } from '../../simulation/models/f13/equations';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F13-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF13({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF13((s) => s.evaluation);
  const rt = useF13((s) => s.runtime);
  const nb = useF13((s) => s.notebook);
  const start = useF13((s) => s.start);
  const setSettings = useF13((s) => s.setSettings);
  const backToIntro = useF13((s) => s.backToIntro);
  const attemptId = useF13((s) => s.attemptId);
  const settings = useF13((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF13(w, nb);
  const ec = expectedCalcF13(w, nb);
  // Verdad del motor: k del resorte, g del lugar y cociente exacto T(60°)/T(5°) (integral elíptica).
  const p = w.params;
  const trueRatio = pendulumPeriod(1, p.g, rad(60)) / pendulumPeriod(1, p.g, rad(5));
  const committed = SIMULATED_ERRORS_F13.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF13(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f13.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f13.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f13.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f13.item.${i.key.replace('f13.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f13.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f13.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f13.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f13.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f13.review.qty')}</th><th>{t('f13.review.yours')}</th><th>{t('f13.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f13.review.kStatic')}</td><td>{f(ec.kStatic, 2)} ± {f(ec.uKStatic, 2)} N/m</td><td>{f(p.k, 2)} N/m</td></tr>
                <tr><td>{t('f13.review.kDyn')}</td><td>{f(ec.kDyn, 2)} ± {f(ec.uKDyn, 2)} N/m</td><td>{f(p.k, 2)} N/m</td></tr>
                <tr><td>{t('f13.review.g')}</td><td>{f(ec.g, 3)} ± {f(ec.uG, 3)} m/s²</td><td>{f(p.g, 3)} m/s²</td></tr>
                <tr><td>{t('f13.review.f100')}</td><td>{f(ec.f100, 3)} Hz</td><td>—</td></tr>
                <tr><td>{t('f13.review.ratio')}</td><td>{f(ec.ratio, 4)}</td><td>{f(trueRatio, 4)}</td></tr>
                <tr><td>{t('f13.review.mass')}</td><td>—</td><td>{f(p.hangerKg * 1000, 2)} g · {f(p.springMass * 1000, 1)} g</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f13.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f13-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
