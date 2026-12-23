/** Acceso al atlas desde los paneles. No descarga el visor: solo enlaza a `#atlas`. */
import { useTranslation } from 'react-i18next';
import { useShell } from '../shell';
import './atlas-card.css';

export function AtlasCard() {
  const { t } = useTranslation();
  const open = useShell((s) => s.open);
  return (
    <section className="pf-section atlas-card" aria-labelledby="atlas-card-title">
      <div>
        <h2 id="atlas-card-title">{t('atlas.ui.open')}</h2>
        <p>{t('atlas.ui.openLead')}</p>
      </div>
      <button type="button" className="btn primary" onClick={() => open('atlas')}>{t('atlas.ui.openButton')} →</button>
    </section>
  );
}
