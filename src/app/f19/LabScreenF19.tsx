import { useTranslation } from 'react-i18next';
import { useF19 } from './store';
import { HudF19 } from './HudF19';
import { LabCanvasF19 } from './LabCanvasF19';
import { ActionPanelF19 } from './ActionPanelF19';
import { NotebookPanelF19 } from './NotebookPanelF19';
import { DialogsF19 } from './DialogsF19';
import { LensF19, eyeTargetFor } from './LensF19';
import { ToastsF19 } from './ui';
import { DemoPanelF19 } from './demo/DemoPanelF19';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF19() {
  const { t } = useTranslation();
  const stage = useF19((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f19.cam.eye')} title={`${t('f19.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF19.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF19() {
  const { t } = useTranslation();
  useF19((s) => s.version);
  const w = useF19((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f19.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f19.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF19() {
  const { t } = useTranslation();
  const notebookOpen = useF19((s) => s.notebookOpen);
  const paused = useF19((s) => s.paused);
  const demo = useF19((s) => !!s.demo);
  const sci = useF19((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF19 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f19${demo ? ' demo' : ''}`}>
          <LabCanvasF19 />
          <ModelChip>{t(`f19.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF19 />}
          <LensF19 />
          <ZoomControlsF19 />
          <ToastsF19 />
          <SafetyBannerF19 />
        </div>
        {notebookOpen ? <NotebookPanelF19 /> : <div />}
      </div>
      <ActionPanelF19 />
      <DialogsF19 />
    </div>
  );
}
