import { useTranslation } from 'react-i18next';
import { useF26 } from './store';
import { HudF26 } from './HudF26';
import { LabCanvasF26 } from './LabCanvasF26';
import { ActionPanelF26 } from './ActionPanelF26';
import { NotebookPanelF26 } from './NotebookPanelF26';
import { DialogsF26 } from './DialogsF26';
import { LensF26, eyeTargetFor } from './LensF26';
import { ToastsF26 } from './ui';
import { DemoPanelF26 } from './demo/DemoPanelF26';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF26() {
  const { t } = useTranslation();
  const stage = useF26((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f26.cam.eye')} title={`${t('f26.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF26.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF26() {
  const { t } = useTranslation();
  useF26((s) => s.version);
  const w = useF26((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f26.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f26.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF26() {
  const { t } = useTranslation();
  const notebookOpen = useF26((s) => s.notebookOpen);
  const paused = useF26((s) => s.paused);
  const demo = useF26((s) => !!s.demo);
  const sci = useF26((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF26 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f26${demo ? ' demo' : ''}`}>
          <LabCanvasF26 />
          <ModelChip>{t(`f26.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF26 />}
          <LensF26 />
          <ZoomControlsF26 />
          <ToastsF26 />
          <SafetyBannerF26 />
        </div>
        {notebookOpen ? <NotebookPanelF26 /> : <div />}
      </div>
      <ActionPanelF26 />
      <DialogsF26 />
    </div>
  );
}
