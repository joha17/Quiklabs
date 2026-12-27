import { useTranslation } from 'react-i18next';
import { useF22 } from './store';
import { HudF22 } from './HudF22';
import { LabCanvasF22 } from './LabCanvasF22';
import { ActionPanelF22 } from './ActionPanelF22';
import { NotebookPanelF22 } from './NotebookPanelF22';
import { DialogsF22 } from './DialogsF22';
import { LensF22, eyeTargetFor } from './LensF22';
import { ToastsF22 } from './ui';
import { DemoPanelF22 } from './demo/DemoPanelF22';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF22() {
  const { t } = useTranslation();
  const stage = useF22((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f22.cam.eye')} title={`${t('f22.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF22.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF22() {
  const { t } = useTranslation();
  useF22((s) => s.version);
  const w = useF22((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f22.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f22.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF22() {
  const { t } = useTranslation();
  const notebookOpen = useF22((s) => s.notebookOpen);
  const paused = useF22((s) => s.paused);
  const demo = useF22((s) => !!s.demo);
  const sci = useF22((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF22 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f22${demo ? ' demo' : ''}`}>
          <LabCanvasF22 />
          <ModelChip>{t(`f22.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF22 />}
          <LensF22 />
          <ZoomControlsF22 />
          <ToastsF22 />
          <SafetyBannerF22 />
        </div>
        {notebookOpen ? <NotebookPanelF22 /> : <div />}
      </div>
      <ActionPanelF22 />
      <DialogsF22 />
    </div>
  );
}
