import { useTranslation } from 'react-i18next';
import { useF19 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF19 } from '../../practices/practice-f19/expected-results';
import { notebookIssuesF19 } from '../../practices/practice-f19/rubric';
import { SIMULATED_ERRORS_F19, errKeyF19 } from '../../practices/practice-f19/error-scenarios';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F19-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF19({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF19((s) => s.evaluation);
  const rt = useF19((s) => s.runtime);
  const nb = useF19((s) => s.notebook);
  const start = useF19((s) => s.start);
  const setSettings = useF19((s) => s.setSettings);
  const backToIntro = useF19((s) => s.backToIntro);
  const attemptId = useF19((s) => s.attemptId);
  const settings = useF19((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF19(w, nb);
  const ec = expectedCalcF19(w, nb);
  // Verdad del motor: R verdadera (a 20 °C) de cada componente de las tablas, la potencia y la temperatura máximas
  // registradas del filamento (de los setup de las lecturas, solo docente).
  const compOf = (id: string) => (id && id in w.comps ? w.comps[id as keyof typeof w.comps] : null);
  const r1 = compOf(nb.curve.comp);
  const r2 = compOf(nb.second.comp);
  const readings = w.readingOrder.map((id) => w.readings[id]).filter(Boolean);
  const curveP = readings.filter((r) => r.kind === 'current' && r.setup?.comp === nb.curve.comp).map((r) => (r.setup!.trueV ?? 0) * (r.setup!.trueI ?? 0));
  const pTrue = curveP.length ? Math.max(...curveP) : NaN;
  const lampSetups = readings.filter((r) => r.kind === 'current' && r.setup?.comp === 'lamp' && Number.isFinite(r.setup.tC)).map((r) => r.setup!);
  const hotSet = lampSetups.length ? lampSetups.reduce((a, b) => ((b.trueV ?? 0) > (a.trueV ?? 0) ? b : a)) : null;
  const rHotTrue = hotSet && hotSet.trueI ? (hotSet.trueV ?? NaN) / hotSet.trueI : NaN;
  const tHotTrue = hotSet ? hotSet.tC ?? NaN : NaN;
  const committed = SIMULATED_ERRORS_F19.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF19(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f19.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f19.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f19.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f19.item.${i.key.replace('f19.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f19.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f19.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f19.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f19.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f19.review.qty')}</th><th>{t('f19.review.yours')}</th><th>{t('f19.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f19.review.rFit')}</td><td>{f(ec.rFit, 2)} ± {f(ec.uRFit, 2)} Ω</td><td>{f(r1?.r20, 2)} Ω</td></tr>
                <tr><td>{t('f19.review.rFit2')}</td><td>{f(ec.rFit2, 2)} ± {f(ec.uRFit2, 2)} Ω</td><td>{f(r2?.r20, 2)} Ω</td></tr>
                <tr><td>{t('f19.review.dev')}</td><td>{f(ec.dev, 2)} %</td><td>{f(ec.devNominal, 2)} % {t('f19.review.vsNominal')}</td></tr>
                <tr><td>{t('f19.review.pMax')}</td><td>{f(ec.pMax, 4)} ± {f(ec.uP, 4)} W</td><td>{f(pTrue, 4)} W</td></tr>
                <tr><td>{t('f19.review.rHot')}</td><td>{f(ec.rHot, 2)} Ω</td><td>{f(rHotTrue, 2)} Ω</td></tr>
                <tr><td>{t('f19.review.tHot')}</td><td>{f(ec.tHot, 0)} °C</td><td>{f(tHotTrue, 0)} °C</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f19.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f19-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
