import { useTranslation } from 'react-i18next';
import { useF23 } from './store';
import { HudF23 } from './HudF23';
import { LabCanvasF23 } from './LabCanvasF23';
import { ActionPanelF23 } from './ActionPanelF23';
import { NotebookPanelF23 } from './NotebookPanelF23';
import { DialogsF23 } from './DialogsF23';
import { LensF23, eyeTargetFor } from './LensF23';
import { ToastsF23 } from './ui';
import { DemoPanelF23 } from './demo/DemoPanelF23';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF23() {
  const { t } = useTranslation();
  const stage = useF23((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f23.cam.eye')} title={`${t('f23.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF23.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF23() {
  const { t } = useTranslation();
  useF23((s) => s.version);
  const w = useF23((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f23.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f23.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF23() {
  const { t } = useTranslation();
  const notebookOpen = useF23((s) => s.notebookOpen);
  const paused = useF23((s) => s.paused);
  const demo = useF23((s) => !!s.demo);
  const sci = useF23((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF23 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f23${demo ? ' demo' : ''}`}>
          <LabCanvasF23 />
          <ModelChip>{t(`f23.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF23 />}
          <LensF23 />
          <ZoomControlsF23 />
          <ToastsF23 />
          <SafetyBannerF23 />
        </div>
        {notebookOpen ? <NotebookPanelF23 /> : <div />}
      </div>
      <ActionPanelF23 />
      <DialogsF23 />
    </div>
  );
}
