import { useTranslation } from 'react-i18next';
import { goToStationF24, useF24 } from './store';
import { F24_STATIONS } from '../../practices/practice-f24/definition';
import { fmtTime } from './ui';

export function HudF24() {
  const { t } = useTranslation();
  useF24((s) => s.version);
  const rt = useF24((s) => s.runtime);
  const st = useF24((s) => s.workflowStage);
  const settings = useF24((s) => s.settings);
  const setSettings = useF24((s) => s.setSettings);
  const paused = useF24((s) => s.paused);
  const setPaused = useF24((s) => s.setPaused);
  const setModal = useF24((s) => s.setModal);
  const toggleNotebook = useF24((s) => s.toggleNotebook);
  const notebookOpen = useF24((s) => s.notebookOpen);
  const time = rt?.world.timeS ?? 0;
  const readings = rt?.world.readingOrder.length ?? 0;
  return (
    <header className="hud" role="toolbar" aria-label="HUD">
      <span className="brand">{t('f24.app.short')}</span>
      <span className="clock" aria-label={t('hud.time')} title={t('hud.time')}>⏱ {fmtTime(time)}</span>
      <span className="stage-pill" aria-live="polite" title={t('hud.stage')}>{t(`f24.stage.${st}`)}</span>
      {readings > 0 && <span className="stage-pill" title={t('f24.hud.readingsTitle')}>{t('f24.hud.readings', { n: readings })}</span>}
      <span className="grow" />
      <nav className="group" aria-label={t('hud.stations')}>
        {F24_STATIONS.map((s) => (
          <button key={s.id} className="btn small station-btn" title={t(`f24.station.${s.id}`)} aria-label={t(`f24.station.${s.id}`)} onClick={() => goToStationF24(s.id)}>
            {s.id}
          </button>
        ))}
      </nav>
      <div className="group">
        <label className="sr-only" htmlFor="f24speed">{t('hud.speed')}</label>
        <select id="f24speed" value={settings.timeScale} title={t('hud.speed')} onChange={(e) => setSettings({ timeScale: Number(e.target.value) })}>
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
