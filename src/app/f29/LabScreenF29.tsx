import { useTranslation } from 'react-i18next';
import { useF29 } from './store';
import { HudF29 } from './HudF29';
import { LabCanvasF29 } from './LabCanvasF29';
import { ActionPanelF29 } from './ActionPanelF29';
import { NotebookPanelF29 } from './NotebookPanelF29';
import { DialogsF29 } from './DialogsF29';
import { LensF29, eyeTargetFor } from './LensF29';
import { ToastsF29 } from './ui';
import { DemoPanelF29 } from './demo/DemoPanelF29';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF29() {
  const { t } = useTranslation();
  const stage = useF29((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f29.cam.eye')} title={`${t('f29.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF29.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF29() {
  const { t } = useTranslation();
  useF29((s) => s.version);
  const w = useF29((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f29.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f29.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF29() {
  const { t } = useTranslation();
  const notebookOpen = useF29((s) => s.notebookOpen);
  const paused = useF29((s) => s.paused);
  const demo = useF29((s) => !!s.demo);
  const sci = useF29((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF29 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f29${demo ? ' demo' : ''}`}>
          <LabCanvasF29 />
          <ModelChip>{t(`f29.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF29 />}
          <LensF29 />
          <ZoomControlsF29 />
          <ToastsF29 />
          <SafetyBannerF29 />
        </div>
        {notebookOpen ? <NotebookPanelF29 /> : <div />}
      </div>
      <ActionPanelF29 />
      <DialogsF29 />
    </div>
  );
}
