import { useTranslation } from 'react-i18next';
import { useF20 } from './store';
import { HudF20 } from './HudF20';
import { LabCanvasF20 } from './LabCanvasF20';
import { ActionPanelF20 } from './ActionPanelF20';
import { NotebookPanelF20 } from './NotebookPanelF20';
import { DialogsF20 } from './DialogsF20';
import { LensF20, eyeTargetFor } from './LensF20';
import { ToastsF20 } from './ui';
import { DemoPanelF20 } from './demo/DemoPanelF20';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF20() {
  const { t } = useTranslation();
  const stage = useF20((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f20.cam.eye')} title={`${t('f20.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF20.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF20() {
  const { t } = useTranslation();
  useF20((s) => s.version);
  const w = useF20((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f20.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f20.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF20() {
  const { t } = useTranslation();
  const notebookOpen = useF20((s) => s.notebookOpen);
  const paused = useF20((s) => s.paused);
  const demo = useF20((s) => !!s.demo);
  const sci = useF20((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF20 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f20${demo ? ' demo' : ''}`}>
          <LabCanvasF20 />
          <ModelChip>{t(`f20.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF20 />}
          <LensF20 />
          <ZoomControlsF20 />
          <ToastsF20 />
          <SafetyBannerF20 />
        </div>
        {notebookOpen ? <NotebookPanelF20 /> : <div />}
      </div>
      <ActionPanelF20 />
      <DialogsF20 />
    </div>
  );
}
