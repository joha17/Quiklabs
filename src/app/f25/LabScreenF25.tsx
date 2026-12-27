import { useTranslation } from 'react-i18next';
import { useF25 } from './store';
import { HudF25 } from './HudF25';
import { LabCanvasF25 } from './LabCanvasF25';
import { ActionPanelF25 } from './ActionPanelF25';
import { NotebookPanelF25 } from './NotebookPanelF25';
import { DialogsF25 } from './DialogsF25';
import { LensF25, eyeTargetFor } from './LensF25';
import { ToastsF25 } from './ui';
import { DemoPanelF25 } from './demo/DemoPanelF25';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF25() {
  const { t } = useTranslation();
  const stage = useF25((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f25.cam.eye')} title={`${t('f25.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF25.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF25() {
  const { t } = useTranslation();
  useF25((s) => s.version);
  const w = useF25((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f25.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f25.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF25() {
  const { t } = useTranslation();
  const notebookOpen = useF25((s) => s.notebookOpen);
  const paused = useF25((s) => s.paused);
  const demo = useF25((s) => !!s.demo);
  const sci = useF25((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF25 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f25${demo ? ' demo' : ''}`}>
          <LabCanvasF25 />
          <ModelChip>{t(`f25.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF25 />}
          <LensF25 />
          <ZoomControlsF25 />
          <ToastsF25 />
          <SafetyBannerF25 />
        </div>
        {notebookOpen ? <NotebookPanelF25 /> : <div />}
      </div>
      <ActionPanelF25 />
      <DialogsF25 />
    </div>
  );
}
