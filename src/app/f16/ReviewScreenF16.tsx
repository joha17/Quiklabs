import { useTranslation } from 'react-i18next';
import { useF16 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF16 } from '../../practices/practice-f16/expected-results';
import { notebookIssuesF16 } from '../../practices/practice-f16/rubric';
import { SIMULATED_ERRORS_F16, errKeyF16 } from '../../practices/practice-f16/error-scenarios';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F16-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF16({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF16((s) => s.evaluation);
  const rt = useF16((s) => s.runtime);
  const nb = useF16((s) => s.notebook);
  const start = useF16((s) => s.start);
  const setSettings = useF16((s) => s.setSettings);
  const backToIntro = useF16((s) => s.backToIntro);
  const attemptId = useF16((s) => s.attemptId);
  const settings = useF16((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF16(w, nb);
  const ec = expectedCalcF16(w, nb);
  // Verdad del motor: capacidad real del vaso y calores específicos reales de los bloques (con su dispersión de fábrica).
  const CcalTrue = w.cup.C;
  const cAlTrue = w.blocks.blockAl.c;
  const cCuTrue = w.blocks.blockCu.c;
  const committed = SIMULATED_ERRORS_F16.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF16(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f16.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f16.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f16.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f16.item.${i.key.replace('f16.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f16.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f16.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f16.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f16.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f16.review.qty')}</th><th>{t('f16.review.yours')}</th><th>{t('f16.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f16.review.Ccal')}</td><td>{f(ec.Ccal, 1)} ± {f(ec.uCcal, 1)} J/K</td><td>{f(CcalTrue, 1)} J/K</td></tr>
                <tr><td>{t('f16.review.cAl')}</td><td>{f(ec.cAl, 0)} ± {f(ec.uAl, 0)} J/(kg·K)</td><td>{f(cAlTrue, 0)} J/(kg·K)</td></tr>
                <tr><td>{t('f16.review.cCu')}</td><td>{f(ec.cCu, 0)} ± {f(ec.uCu, 0)} J/(kg·K)</td><td>{f(cCuTrue, 0)} J/(kg·K)</td></tr>
                <tr><td>{t('f16.review.qLoss')}</td><td>{f(ec.qLoss, 0)} J</td><td>—</td></tr>
                <tr><td>{t('f16.review.delayRatio')}</td><td>{f(ec.delayRatio, 2)}</td><td>{f((w.params.bar.k.cu / (w.params.bar.rho.cu * w.params.bar.c.cu)) / (w.params.bar.k.al / (w.params.bar.rho.al * w.params.bar.c.al)), 2)} (α_Cu/α_Al)</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f16.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f16-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
