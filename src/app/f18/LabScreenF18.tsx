import { useTranslation } from 'react-i18next';
import { useF18 } from './store';
import { HudF18 } from './HudF18';
import { LabCanvasF18 } from './LabCanvasF18';
import { ActionPanelF18 } from './ActionPanelF18';
import { NotebookPanelF18 } from './NotebookPanelF18';
import { DialogsF18 } from './DialogsF18';
import { LensF18, eyeTargetFor } from './LensF18';
import { ToastsF18 } from './ui';
import { DemoPanelF18 } from './demo/DemoPanelF18';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF18() {
  const { t } = useTranslation();
  const stage = useF18((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f18.cam.eye')} title={`${t('f18.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF18.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF18() {
  const { t } = useTranslation();
  useF18((s) => s.version);
  const w = useF18((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f18.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f18.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF18() {
  const { t } = useTranslation();
  const notebookOpen = useF18((s) => s.notebookOpen);
  const paused = useF18((s) => s.paused);
  const demo = useF18((s) => !!s.demo);
  const sci = useF18((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF18 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f18${demo ? ' demo' : ''}`}>
          <LabCanvasF18 />
          <ModelChip>{t(`f18.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF18 />}
          <LensF18 />
          <ZoomControlsF18 />
          <ToastsF18 />
          <SafetyBannerF18 />
        </div>
        {notebookOpen ? <NotebookPanelF18 /> : <div />}
      </div>
      <ActionPanelF18 />
      <DialogsF18 />
    </div>
  );
}
