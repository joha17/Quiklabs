import { useTranslation } from 'react-i18next';
import { useF30 } from './store';
import { HudF30 } from './HudF30';
import { LabCanvasF30 } from './LabCanvasF30';
import { ActionPanelF30 } from './ActionPanelF30';
import { NotebookPanelF30 } from './NotebookPanelF30';
import { DialogsF30 } from './DialogsF30';
import { LensF30, eyeTargetFor } from './LensF30';
import { ToastsF30 } from './ui';
import { DemoPanelF30 } from './demo/DemoPanelF30';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF30() {
  const { t } = useTranslation();
  const stage = useF30((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f30.cam.eye')} title={`${t('f30.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF30.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF30() {
  const { t } = useTranslation();
  useF30((s) => s.version);
  const w = useF30((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f30.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f30.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF30() {
  const { t } = useTranslation();
  const notebookOpen = useF30((s) => s.notebookOpen);
  const paused = useF30((s) => s.paused);
  const demo = useF30((s) => !!s.demo);
  const sci = useF30((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF30 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f30${demo ? ' demo' : ''}`}>
          <LabCanvasF30 />
          <ModelChip>{t(`f30.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF30 />}
          <LensF30 />
          <ZoomControlsF30 />
          <ToastsF30 />
          <SafetyBannerF30 />
        </div>
        {notebookOpen ? <NotebookPanelF30 /> : <div />}
      </div>
      <ActionPanelF30 />
      <DialogsF30 />
    </div>
  );
}
