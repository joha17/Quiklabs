import { useTranslation } from 'react-i18next';
import { useF28 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF28 } from '../../practices/practice-f28/expected-results';
import { notebookIssuesF28 } from '../../practices/practice-f28/rubric';
import { SIMULATED_ERRORS_F28, errKeyF28 } from '../../practices/practice-f28/error-scenarios';
import { polarizerTransmissionF28 } from '../../simulation/f28-world/world';
import { blackbodyEfficacy } from '../../simulation/models/f28/spectra';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F28-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF28({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF28((s) => s.evaluation);
  const rt = useF28((s) => s.runtime);
  const nb = useF28((s) => s.notebook);
  const start = useF28((s) => s.start);
  const setSettings = useF28((s) => s.setSettings);
  const backToIntro = useF28((s) => s.backToIntro);
  const attemptId = useF28((s) => s.attemptId);
  const settings = useF28((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF28(w, nb);
  const ec = expectedCalcF28(w, nb);
  // Verdad del motor: paso real de la red, potencia radiada y eficacia de la lámpara a su tensión nominal, panel y Malus.
  const p = w.params;
  const dTrue = w.spectro.d * 1e6;
  const PradTrue = p.bulb.radFrac * p.bulb.V0 * p.bulb.I0 * p.bulb.glassT;
  const KTrue = blackbodyEfficacy(p.bulb.T0);
  const pr = nb.panelRows.map((r) => (r.xId ? w.readings[r.xId]?.value : NaN) ?? NaN).map((cm) => cm / 100);
  const a = p.panel.radiusM;
  const panelTrue = pr.length >= 2 ? (pr[1] * pr[1] + a * a) / (pr[0] * pr[0] + a * a) : NaN;
  const pol = (deg: number) => polarizerTransmissionF28(w, [{ seat: 'p1', deg: 0, damaged: w.pols.pol1.damaged }, { seat: 'p2', deg, damaged: w.pols.pol2.damaged }]);
  const malusTrue = pol(60) / pol(0);
  const committed = SIMULATED_ERRORS_F28.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF28(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f28.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f28.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f28.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f28.item.${i.key.replace('f28.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f28.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f28.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f28.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f28.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f28.review.qty')}</th><th>{t('f28.review.yours')}</th><th>{t('f28.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f28.review.d')}</td><td>{f(ec.d, 4)} ± {f(ec.ud, 4)} µm</td><td>{f(dTrue, 4)} µm</td></tr>
                <tr><td>{t('f28.review.slope')}</td><td>{f(ec.slope, 3)} ± {f(ec.uSlope, 3)}</td><td>−2,000</td></tr>
                <tr><td>{t('f28.review.Prad')}</td><td>{f(ec.Prad, 2)} ± {f(ec.uPrad, 2)} W</td><td>{f(PradTrue, 2)} W</td></tr>
                <tr><td>{t('f28.review.K')}</td><td>{f(ec.K, 1)} lm/W</td><td>{f(KTrue, 1)} lm/W</td></tr>
                <tr><td>{t('f28.review.panel')}</td><td>{f(ec.panelRatio, 2)}</td><td>{f(panelTrue, 2)} ({t('f28.review.point')} {f(ec.panelPoint, 2)})</td></tr>
                <tr><td>{t('f28.review.malus')}</td><td>{f(ec.malus60, 3)}</td><td>{f(malusTrue, 3)}</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f28.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f28-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
