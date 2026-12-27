import { useTranslation } from 'react-i18next';
import { useF14 } from './store';
import { HudF14 } from './HudF14';
import { LabCanvasF14 } from './LabCanvasF14';
import { ActionPanelF14 } from './ActionPanelF14';
import { NotebookPanelF14 } from './NotebookPanelF14';
import { DialogsF14 } from './DialogsF14';
import { LensF14, eyeTargetFor } from './LensF14';
import { ToastsF14 } from './ui';
import { DemoPanelF14 } from './demo/DemoPanelF14';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF14() {
  const { t } = useTranslation();
  const stage = useF14((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f14.cam.eye')} title={`${t('f14.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF14.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF14() {
  const { t } = useTranslation();
  useF14((s) => s.version);
  const w = useF14((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f14.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f14.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF14() {
  const { t } = useTranslation();
  const notebookOpen = useF14((s) => s.notebookOpen);
  const paused = useF14((s) => s.paused);
  const demo = useF14((s) => !!s.demo);
  const sci = useF14((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF14 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f14${demo ? ' demo' : ''}`}>
          <LabCanvasF14 />
          <ModelChip>{t(`f14.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF14 />}
          <LensF14 />
          <ZoomControlsF14 />
          <ToastsF14 />
          <SafetyBannerF14 />
        </div>
        {notebookOpen ? <NotebookPanelF14 /> : <div />}
      </div>
      <ActionPanelF14 />
      <DialogsF14 />
    </div>
  );
}
