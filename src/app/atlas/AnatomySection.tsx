/**
 * Segmento «Anatomía» del módulo de laboratorios: una tarjeta por sesión del atlas, con el mismo diseño que las demás.
 * No descarga el visor: solo enlaza a `#afh01`…`#afh11` y a la portada `#atlas`. Las sesiones no se asignan a un curso.
 */
import { useTranslation } from 'react-i18next';
import { SESSIONS } from '../../atlas/sessions';
import { ATLAS_IDS } from '../../labs/registry';
import { useShell } from '../shell';

const ART = import.meta.glob<string>('./art/wide/*.webp', { eager: true, import: 'default' });

export function AnatomySection() {
  const { t } = useTranslation();
  const open = useShell((s) => s.open);
  const area = t('menu.subject.anatomy');
  return (
    <section className="lab-subject" aria-labelledby="lab-subject-anatomy" data-testid="labs-anatomy">
      <h3 id="lab-subject-anatomy" className="lab-subject-title">
        <span className="lab-subject-dot subject-anatomy" aria-hidden="true" />
        {area} <span className="lab-subject-count">{t('menu.subjectCount', { count: ATLAS_IDS.length })}</span>
      </h3>
      <div className="lab-subject-lead">
        <p>{t('atlas.ui.openLead')}</p>
        <button type="button" className="btn small" onClick={() => open('atlas')}>{t('atlas.ui.openButton')} →</button>
      </div>
      <ul className="lab-cards" aria-label={t('menu.subjectList', { subject: area })}>
        {ATLAS_IDS.map((id) => {
          const title = t(`atlas.session.${id}.n`);
          return (
            <li key={id}>
              <article className="lab-card" data-atlas={id}>
                <div className="lab-card-art art-atlas" style={{ backgroundImage: `url(${ART[`./art/wide/${id}.webp`]})` }}>
                  <span className="lab-subject-badge subject-anatomy">{area}</span>
                  <h4 className="lab-card-title">{title}</h4>
                </div>
                <div className="lab-card-body">
                  <p>{t(`atlas.session.${id}.s`)}</p>
                  <ul className="lab-tags" aria-label={t('menu.tagsLabel')}>
                    <li className="lab-tag tag-type">{t('atlas.ui.free')}</li>
                    <li className="lab-tag tag-features">{t('atlas.ui.ungraded')}</li>
                  </ul>
                  <p>{t(`atlas.session.${id}.d`)}</p>
                  <div className="lab-card-meta">
                    <span>{SESSIONS[id].code}</span>
                    <span>{t('atlas.ui.cardMeta', { v: SESSIONS[id].structureIds.length, p: SESSIONS[id].processIds.length })}</span>
                  </div>
                  <button type="button" className="btn primary" onClick={() => open(id)} aria-label={t('menu.enterLabel', { title })}>
                    {t('menu.enter')} →
                  </button>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
