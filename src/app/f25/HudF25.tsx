import { useTranslation } from 'react-i18next';
import { goToStationF25, useF25 } from './store';
import { F25_STATIONS } from '../../practices/practice-f25/definition';
import { fmtTime } from './ui';

export function HudF25() {
  const { t } = useTranslation();
  useF25((s) => s.version);
  const rt = useF25((s) => s.runtime);
  const st = useF25((s) => s.workflowStage);
  const settings = useF25((s) => s.settings);
  const setSettings = useF25((s) => s.setSettings);
  const paused = useF25((s) => s.paused);
  const setPaused = useF25((s) => s.setPaused);
  const setModal = useF25((s) => s.setModal);
  const toggleNotebook = useF25((s) => s.toggleNotebook);
  const notebookOpen = useF25((s) => s.notebookOpen);
  const time = rt?.world.timeS ?? 0;
  const readings = rt?.world.readingOrder.length ?? 0;
  return (
    <header className="hud" role="toolbar" aria-label="HUD">
      <span className="brand">{t('f25.app.short')}</span>
      <span className="clock" aria-label={t('hud.time')} title={t('hud.time')}>⏱ {fmtTime(time)}</span>
      <span className="stage-pill" aria-live="polite" title={t('hud.stage')}>{t(`f25.stage.${st}`)}</span>
      {readings > 0 && <span className="stage-pill" title={t('f25.hud.readingsTitle')}>{t('f25.hud.readings', { n: readings })}</span>}
      <span className="grow" />
      <nav className="group" aria-label={t('hud.stations')}>
        {F25_STATIONS.map((s) => (
          <button key={s.id} className="btn small station-btn" title={t(`f25.station.${s.id}`)} aria-label={t(`f25.station.${s.id}`)} onClick={() => goToStationF25(s.id)}>
            {s.id}
          </button>
        ))}
      </nav>
      <div className="group">
        <label className="sr-only" htmlFor="f25speed">{t('hud.speed')}</label>
        <select id="f25speed" value={settings.timeScale} title={t('hud.speed')} onChange={(e) => setSettings({ timeScale: Number(e.target.value) })}>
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
