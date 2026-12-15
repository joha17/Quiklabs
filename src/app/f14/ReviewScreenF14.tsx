import { useTranslation } from 'react-i18next';
import { useF14 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF14 } from '../../practices/practice-f14/expected-results';
import { notebookIssuesF14 } from '../../practices/practice-f14/rubric';
import { SIMULATED_ERRORS_F14, errKeyF14 } from '../../practices/practice-f14/error-scenarios';
import { omega0, omegaPeak, zetaOf } from '../../simulation/models/f14/equations';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F14-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF14({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF14((s) => s.evaluation);
  const rt = useF14((s) => s.runtime);
  const nb = useF14((s) => s.notebook);
  const start = useF14((s) => s.start);
  const setSettings = useF14((s) => s.setSettings);
  const backToIntro = useF14((s) => s.backToIntro);
  const attemptId = useF14((s) => s.attemptId);
  const settings = useF14((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF14(w, nb);
  const ec = expectedCalcF14(w, nb);
  // Verdad del motor: k del resorte, f₀, b real del émbolo en el dial de la ruta (escala del aparato + aire) y pico.
  const p = w.params;
  const f0True = omega0(p.k, p.m) / (2 * Math.PI);
  const dial = Number.isFinite(ec.dial) ? ec.dial : 0.4;
  const bTrue = dial * w.damper.scale + p.bAir;
  const committed = SIMULATED_ERRORS_F14.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF14(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f14.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f14.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f14.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f14.item.${i.key.replace('f14.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f14.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f14.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f14.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f14.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f14.review.qty')}</th><th>{t('f14.review.yours')}</th><th>{t('f14.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f14.review.k')}</td><td>{f(ec.k, 2)} ± {f(ec.uK, 2)} N/m</td><td>{f(p.k, 2)} N/m</td></tr>
                <tr><td>{t('f14.review.f0')}</td><td>{f(ec.f0, 3)} ± {f(ec.uF0, 3)} Hz</td><td>{f(f0True, 3)} Hz</td></tr>
                <tr><td>{t('f14.review.b', { dial: f(dial, 1) })}</td><td>{f(ec.b, 3)} kg/s</td><td>{f(bTrue, 3)} kg/s</td></tr>
                <tr><td>{t('f14.review.zeta')}</td><td>{f(ec.zeta, 3)}</td><td>{f(zetaOf(bTrue, p.k, p.m), 3)}</td></tr>
                <tr><td>{t('f14.review.fPeak')}</td><td>{f(ec.fPeak, 3)} Hz</td><td>{f(omegaPeak(p.k, p.m, bTrue) / (2 * Math.PI), 3)} Hz</td></tr>
                <tr><td>{t('f14.review.heat')}</td><td>{f(ec.heat, 4)} J</td><td>{f(w.energy.damperHeat + w.energy.airHeat, 4)} J</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f14.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f14-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
