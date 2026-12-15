import { useTranslation } from 'react-i18next';
import { useF21 } from './store';
import { downloadJson } from '../persistence';
import { newSeed } from '../../simulation/core/rng';
import { expectedCalcF21 } from '../../practices/practice-f21/expected-results';
import { notebookIssuesF21 } from '../../practices/practice-f21/rubric';
import { SIMULATED_ERRORS_F21, errKeyF21 } from '../../practices/practice-f21/error-scenarios';
import { siteOfF21 } from '../../simulation/f21-world/world';
import { squareCoilCenter } from '../../simulation/models/f21/equations';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/** Revisión: puntaje por componente, diagnóstico causal (errores F21-Exx) y comparación con la verdad del motor. */
export function ReviewScreenF21({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const ev = useF21((s) => s.evaluation);
  const rt = useF21((s) => s.runtime);
  const nb = useF21((s) => s.notebook);
  const start = useF21((s) => s.start);
  const setSettings = useF21((s) => s.setSettings);
  const backToIntro = useF21((s) => s.backToIntro);
  const attemptId = useF21((s) => s.attemptId);
  const settings = useF21((s) => s.settings);
  if (!ev || !rt) return null;
  const w = rt.world;
  const feedback = ev.components.flatMap((c) => c.items.filter((i) => i.feedbackKey && i.ok !== true).map((i) => ({ comp: c.id, key: i.feedbackKey!, params: i.params })));
  const issues = notebookIssuesF21(w, nb);
  const ec = expectedCalcF21(w, nb);
  // Verdad del motor: campo terrestre del sitio, momento del imán y constante de la bobina (Biot–Savart del cuadrado).
  const site = siteOfF21(w);
  const inclTrue = (Math.atan2(site.bDown, site.bh) * 180) / Math.PI;
  const kITrue = squareCoilCenter(ec.nI, 1, w.params.coil.a) * 1e6;
  const kNTrue = squareCoilCenter(1, ec.iN, w.params.coil.a) * 1e6;
  const committed = SIMULATED_ERRORS_F21.filter((x) => (w.evidence[x.evidenceKey] ?? 0) > 0 || issues.includes(`nb:${errKeyF21(x)}`));
  return (
    <main className="review">
      <div className="review-card">
        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('f21.review.title')}</h1>
            <span className="hint">{t(`mode.${settings.mode}`)} · {t(`f21.intro.sci.${w.params.scientificMode}`)} · semilla {w.seed} · {Math.round(w.timeS / 60)} min</span>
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
              <strong>{t(`f21.comp.${c.id}`)} <span className="hint">({Math.round(c.weight * 100)} %)</span></strong>
              <span>{pct(c.score)}</span>
              <div className="bar"><span style={{ width: `${Math.round(c.score * 100)}%` }} /></div>
              <details style={{ gridColumn: '1 / -1' }}>
                <summary className="hint">{t('p3.review.detail')}</summary>
                <ul className="fb-list">
                  {c.items.map((i) => (
                    <li key={i.key}>
                      <span className={i.ok === true ? 'ok' : i.ok === null ? 'pending' : 'bad'}>{i.ok === true ? '✓' : i.ok === null ? '◐' : '✗'}</span>{' '}
                      {t(`f21.item.${i.key.replace('f21.', '')}`)} <span className="hint">({i.points.toFixed(1)}/{i.max})</span>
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
          {feedback.length ? <ul className="fb-list">{feedback.map((x, i) => <li key={i}><strong>{t(`f21.comp.${x.comp}`)}:</strong> {t(x.key, x.params)}</li>)}</ul> : <p className="ok">✓</p>}
        </section>

        <section className="panel">
          <h2>{t('f21.review.causes')}</h2>
          {committed.length ? (
            <ul className="fb-list">{committed.map((x) => <li key={x.id}><strong>{x.id}</strong> · {t(x.feedbackKey)}</li>)}</ul>
          ) : <p className="ok">✓ {t('f21.review.noErrors')}</p>}
        </section>

        <section className="panel">
          <h2>{t('f21.review.quant')}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>{t('f21.review.qty')}</th><th>{t('f21.review.yours')}</th><th>{t('f21.review.engine')}</th></tr></thead>
              <tbody>
                <tr><td>{t('f21.review.bh')}</td><td>{f(ec.bh, 1)} ± {f(ec.uBh, 1)} µT</td><td>{f(site.bh, 1)} µT</td></tr>
                <tr><td>{t('f21.review.incl')}</td><td>{f(ec.incl, 1)}°</td><td>{f(inclTrue, 1)}°</td></tr>
                <tr><td>{t('f21.review.m')}</td><td>{f(ec.m, 3)} ± {f(ec.uM, 3)} A·m²</td><td>{f(w.params.magnet.m, 3)} A·m²</td></tr>
                <tr><td>{t('f21.review.ratio')}</td><td>{f(ec.ratio, 2)}</td><td>8,00</td></tr>
                <tr><td>{t('f21.review.kI')}</td><td>{f(ec.kI, 2)} ± {f(ec.uKI, 2)} µT/A</td><td>{f(kITrue, 2)} µT/A</td></tr>
                <tr><td>{t('f21.review.kN')}</td><td>{f(ec.kN, 3)} ± {f(ec.uKN, 3)} µT</td><td>{f(kNTrue, 3)} µT</td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">{t('f21.review.note')}</p>
        </section>

        <section className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => start({ sameSeed: true })}>{t('review.newSame')}</button>
          <button className="btn" onClick={() => { setSettings({ seed: newSeed() }); start({ sameSeed: true }); }}>{t('review.newSeed')}</button>
          <button className="btn" onClick={() => downloadJson(`informe-f21-${attemptId}.json`, { attemptId, settings, evaluation: ev, readings: w.readings, notebook: nb, issues, actions: rt.actions })}>{t('review.export')}</button>
          <button className="btn ghost" onClick={() => window.print()}>{t('p10.nb.print')}</button>
          <button className="btn ghost" onClick={backToIntro}>{t('review.back')}</button>
          <button className="btn ghost" onClick={onBack}>{t('menu.back')}</button>
        </section>
      </div>
    </main>
  );
}
