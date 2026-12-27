import { useTranslation } from 'react-i18next';
import { useF15 } from './store';
import { HudF15 } from './HudF15';
import { LabCanvasF15 } from './LabCanvasF15';
import { ActionPanelF15 } from './ActionPanelF15';
import { NotebookPanelF15 } from './NotebookPanelF15';
import { DialogsF15 } from './DialogsF15';
import { LensF15, eyeTargetFor } from './LensF15';
import { ToastsF15 } from './ui';
import { DemoPanelF15 } from './demo/DemoPanelF15';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF15() {
  const { t } = useTranslation();
  const stage = useF15((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f15.cam.eye')} title={`${t('f15.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF15.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF15() {
  const { t } = useTranslation();
  useF15((s) => s.version);
  const w = useF15((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f15.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f15.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF15() {
  const { t } = useTranslation();
  const notebookOpen = useF15((s) => s.notebookOpen);
  const paused = useF15((s) => s.paused);
  const demo = useF15((s) => !!s.demo);
  const sci = useF15((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF15 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f15${demo ? ' demo' : ''}`}>
          <LabCanvasF15 />
          <ModelChip>{t(`f15.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF15 />}
          <LensF15 />
          <ZoomControlsF15 />
          <ToastsF15 />
          <SafetyBannerF15 />
        </div>
        {notebookOpen ? <NotebookPanelF15 /> : <div />}
      </div>
      <ActionPanelF15 />
      <DialogsF15 />
    </div>
  );
}
