import { useTranslation } from 'react-i18next';
import { goToStationF19, useF19 } from './store';
import { F19_STATIONS } from '../../practices/practice-f19/definition';
import { fmtTime } from './ui';

export function HudF19() {
  const { t } = useTranslation();
  useF19((s) => s.version);
  const rt = useF19((s) => s.runtime);
  const st = useF19((s) => s.workflowStage);
  const settings = useF19((s) => s.settings);
  const setSettings = useF19((s) => s.setSettings);
  const paused = useF19((s) => s.paused);
  const setPaused = useF19((s) => s.setPaused);
  const setModal = useF19((s) => s.setModal);
  const toggleNotebook = useF19((s) => s.toggleNotebook);
  const notebookOpen = useF19((s) => s.notebookOpen);
  const time = rt?.world.timeS ?? 0;
  const readings = rt?.world.readingOrder.length ?? 0;
  return (
    <header className="hud" role="toolbar" aria-label="HUD">
      <span className="brand">{t('f19.app.short')}</span>
      <span className="clock" aria-label={t('hud.time')} title={t('hud.time')}>⏱ {fmtTime(time)}</span>
      <span className="stage-pill" aria-live="polite" title={t('hud.stage')}>{t(`f19.stage.${st}`)}</span>
      {readings > 0 && <span className="stage-pill" title={t('f19.hud.readingsTitle')}>{t('f19.hud.readings', { n: readings })}</span>}
      <span className="grow" />
      <nav className="group" aria-label={t('hud.stations')}>
        {F19_STATIONS.map((s) => (
          <button key={s.id} className="btn small station-btn" title={t(`f19.station.${s.id}`)} aria-label={t(`f19.station.${s.id}`)} onClick={() => goToStationF19(s.id)}>
            {s.id}
          </button>
        ))}
      </nav>
      <div className="group">
        <label className="sr-only" htmlFor="f19speed">{t('hud.speed')}</label>
        <select id="f19speed" value={settings.timeScale} title={t('hud.speed')} onChange={(e) => setSettings({ timeScale: Number(e.target.value) })}>
          {[1, 2, 3, 5].map((v) => <option key={v} value={v}>×{v}</option>)}
        </select>
        <button className="btn small" onClick={() => setPaused(!paused)} aria-pressed={paused}>{paused ? `▶ ${t('hud.play')}` : `⏸ ${t('hud.pause')}`}</button>
      </div>
      <div className="group">
        <button className="btn small" aria-pressed={notebookOpen} onClick={toggleNotebook}>📓 {t('hud.notebook')}</button>
        <button className="btn small" onClick={() => setModal({ kind: 'settings' })}>⚙ {t('hud.settings')}</button>
        <button className="btn small" onClick={() => setModal({ kind: 'help' })}>? {t('hud.help')}</button>
        <button className="btn small primary" onClick={() => setModal({ kind: 'submit' })}>{t('hud.submit')}</button>
      </div>
    </header>
  );
}
