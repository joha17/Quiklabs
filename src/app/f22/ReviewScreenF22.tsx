import { useTranslation } from 'react-i18next';
import { useF22 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF22 } from '../../practices/practice-f22/expected-results';
import { notebookIssuesF22 } from '../../practices/practice-f22/rubric';
import { SIMULATED_ERRORS_F22, errKeyF22 } from '../../practices/practice-f22/error-scenarios';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F22-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF22({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF22((s) => s.evaluation);
  const rt = useF22((s) => s.runtime);
  const nb = useF22((s) => s.notebook);
  const start = useF22((s) => s.start);
  const setSettings = useF22((s) => s.setSettings);
  const backToIntro = useF22((s) => s.backToIntro);
  const attemptId = useF22((s) => s.attemptId);
  const settings = useF22((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF22(w, nb);
  const ec = expectedCalcF22(w, nb);
  // Verdad del motor: F/I, B del entrehierro, F/sen θ de la varilla y τ/sen θ de la espira, de los montajes reales.
  const reads = w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  const sinOf = (deg: number) => Math.sin((deg * Math.PI) / 180);
  const kFITrue = mean(reads.filter((r) => r.kind === 'mass' && r.setup.plate && Math.abs(r.setup.i) > 0.1).map((r) => Math.abs(r.setup.trueF / r.setup.i)));
  const bBalTrue = mean(reads.filter((r) => r.kind === 'mass' && r.setup.plate).map((r) => r.setup.bBal).slice(0, 1));
  const kRodTrue = mean(reads.filter((r) => r.kind === 'force' && Math.abs(sinOf(r.setup.theta)) > 0.3).map((r) => Math.abs(r.trueValue / sinOf(r.setup.theta))));
  const kLoopTrue = mean(reads.filter((r) => r.kind === 'torque' && Math.abs(sinOf(r.setup.theta)) > 0.3).map((r) => Math.abs(r.trueValue / sinOf(r.setup.theta))));
  const committed = SIMULATED_ERRORS_F22.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF22(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f22.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f22.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f22.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f22.item.${i.key.replace('f22.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f22.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f22.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f22.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f22.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f22.review.qty')}</th><th>{t('f22.review.yours')}</th><th>{t('f22.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f22.review.kFI')}</td><td>{f(ec.kFI, 5)} ± {f(ec.uKFI, 5)} N/A</td><td>{f(kFITrue, 5)} N/A</td></tr>
                <tr><td>{t('f22.review.Bbal')}</td><td>{f(ec.Bbal, 3)} ± {f(ec.uBbal, 3)} T</td><td>{f(bBalTrue, 3)} T</td></tr>
                <tr><td>{t('f22.review.Bprobe')}</td><td>{f(ec.Bprobe, 3)} T</td><td>{f(bBalTrue, 3)} T</td></tr>
                <tr><td>{t('f22.review.kRod')}</td><td>{f(ec.kRod, 4)} ± {f(ec.uKRod, 4)} N</td><td>{f(kRodTrue, 4)} N</td></tr>
                <tr><td>{t('f22.review.kLoop')}</td><td>{f(ec.kLoop, 4)} ± {f(ec.uKLoop, 4)} N·m</td><td>{f(kLoopTrue, 4)} N·m</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f22.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f22-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
