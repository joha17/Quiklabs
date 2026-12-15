import { useTranslation } from 'react-i18next';
import { useF24 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF24 } from '../../practices/practice-f24/expected-results';
import { notebookIssuesF24 } from '../../practices/practice-f24/rubric';
import { SIMULATED_ERRORS_F24, errKeyF24 } from '../../practices/practice-f24/error-scenarios';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F24-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF24({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF24((s) => s.evaluation);
  const rt = useF24((s) => s.runtime);
  const nb = useF24((s) => s.notebook);
  const start = useF24((s) => s.start);
  const setSettings = useF24((s) => s.setSettings);
  const backToIntro = useF24((s) => s.backToIntro);
  const attemptId = useF24((s) => s.attemptId);
  const settings = useF24((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF24(w, nb);
  const ec = expectedCalcF24(w, nb);
  // Verdad del motor: N y B verdaderos del montaje de las capturas y potencias verdaderas.
  const peak0 = nb.speedRows.map((r) => (r.peakId ? w.readings[r.peakId] : undefined)).find(Boolean);
  const kTrue = peak0?.setup?.trueN != null && peak0.setup.trueB != null ? peak0.setup.trueN * peak0.setup.trueB * w.params.areaM2 : NaN;
  const pinR = nb.energyRow.pinId ? w.readings[nb.energyRow.pinId] : undefined;
  const poutR = nb.energyRow.poutId ? w.readings[nb.energyRow.poutId] : undefined;
  const etaTrue = pinR && poutR ? poutR.trueValue / pinR.trueValue : NaN;
  const committed = SIMULATED_ERRORS_F24.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF24(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f24.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f24.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f24.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f24.item.${i.key.replace('f24.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f24.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f24.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f24.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f24.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f24.review.qty')}</th><th>{t('f24.review.yours')}</th><th>{t('f24.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f24.review.k')}</td><td>{f(ec.k, 4)} ± {f(ec.uK, 4)} V·s/rad</td><td>{f(kTrue, 4)} V·s/rad</td></tr>
                <tr><td>{t('f24.review.slope')}</td><td>{f(ec.slope, 4)} ± {f(ec.uSlope, 4)} V·s/rad</td><td>{f(kTrue, 4)} V·s/rad</td></tr>
                <tr><td>{t('f24.review.ratio')}</td><td>{f(ec.ratio, 3)}</td><td>{f(Math.SQRT1_2, 3)}</td></tr>
                <tr><td>{t('f24.review.eta')}</td><td>{f(ec.eta, 3)} ± {f(ec.uEta, 3)}</td><td>{f(etaTrue, 3)}</td></tr>
                <tr><td>{t('f24.review.pfric')}</td><td>{f(ec.pfric, 3)} W</td><td>{pinR && poutR ? f(pinR.trueValue - poutR.trueValue, 3) : '—'} W</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f24.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f24-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
