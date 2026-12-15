import { useTranslation } from 'react-i18next';
import { useF18 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF18 } from '../../practices/practice-f18/expected-results';
import { notebookIssuesF18 } from '../../practices/practice-f18/rubric';
import { SIMULATED_ERRORS_F18, errKeyF18 } from '../../practices/practice-f18/error-scenarios';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F18-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF18({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF18((s) => s.evaluation);
  const rt = useF18((s) => s.runtime);
  const nb = useF18((s) => s.notebook);
  const start = useF18((s) => s.start);
  const setSettings = useF18((s) => s.setSettings);
  const backToIntro = useF18((s) => s.backToIntro);
  const attemptId = useF18((s) => s.attemptId);
  const settings = useF18((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF18(w, nb);
  const ec = expectedCalcF18(w, nb);
  // Verdad del motor: τ del circuito de cada registro, R·C verdaderos y C verdadera de las placas al leer.
  const runs = w.runOrder.map((i) => w.runs[i]).filter(Boolean);
  const chargeRun = runs.find((r) => r.setup.switchPos === 'charge' && r.setup.supplyMode === 'dc');
  const tauTrue = chargeRun?.setup.trueTau ?? NaN;
  const disRun = runs.find((r) => r.setup.switchPos === 'discharge');
  const rcTrue = disRun ? disRun.setup.trueR * disRun.setup.trueC : NaN;
  const reads = w.readingOrder.map((id) => w.readings[id]);
  const airQ = reads.find((r) => r.kind === 'charge' && r.setup?.battery && (r.setup?.slabF ?? 0) < 0.02);
  const slabQ = reads.find((r) => r.kind === 'charge' && r.setup?.battery && (r.setup?.slabF ?? 0) > 0.98);
  const cAirTrue = (airQ?.setup?.trueCp ?? NaN) * 1e12;
  const erTrue = slabQ && airQ ? (slabQ.setup?.trueCp ?? NaN) / (airQ.setup?.trueCp ?? NaN) : NaN;
  const committed = SIMULATED_ERRORS_F18.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF18(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f18.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f18.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f18.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f18.item.${i.key.replace('f18.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f18.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f18.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f18.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f18.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f18.review.qty')}</th><th>{t('f18.review.yours')}</th><th>{t('f18.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f18.review.tau')}</td><td>{f(ec.tau, 3)} ± {f(ec.uTau, 3)} s</td><td>{f(tauTrue, 3)} s</td></tr>
                <tr><td>{t('f18.review.rc')}</td><td>{f(ec.rc, 3)} s</td><td>{f(rcTrue, 3)} s</td></tr>
                <tr><td>{t('f18.review.cAir')}</td><td>{f(ec.cAir, 2)} ± {f(ec.uCAir, 2)} pF</td><td>{f(cAirTrue, 2)} pF</td></tr>
                <tr><td>{t('f18.review.cAirPred')}</td><td>{f(ec.cAirPred, 2)} ± {f(ec.uCAirPred, 2)} pF</td><td>{f(cAirTrue, 2)} pF</td></tr>
                <tr><td>{t('f18.review.er')}</td><td>{f(ec.er, 3)} ± {f(ec.uEr, 3)}</td><td>{f(erTrue, 3)} ({t('f18.review.erSlab', { er: f(w.params.plates.er, 2) })})</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f18.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f18-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
