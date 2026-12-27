import { useTranslation } from 'react-i18next';
import { useF13 } from './store';
import { HudF13 } from './HudF13';
import { LabCanvasF13 } from './LabCanvasF13';
import { ActionPanelF13 } from './ActionPanelF13';
import { NotebookPanelF13 } from './NotebookPanelF13';
import { DialogsF13 } from './DialogsF13';
import { LensF13, eyeTargetFor } from './LensF13';
import { ToastsF13 } from './ui';
import { DemoPanelF13 } from './demo/DemoPanelF13';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF13() {
  const { t } = useTranslation();
  const stage = useF13((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f13.cam.eye')} title={`${t('f13.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF13.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF13() {
  const { t } = useTranslation();
  useF13((s) => s.version);
  const w = useF13((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f13.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f13.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF13() {
  const { t } = useTranslation();
  const notebookOpen = useF13((s) => s.notebookOpen);
  const paused = useF13((s) => s.paused);
  const demo = useF13((s) => !!s.demo);
  const sci = useF13((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF13 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f13${demo ? ' demo' : ''}`}>
          <LabCanvasF13 />
          <ModelChip>{t(`f13.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF13 />}
          <LensF13 />
          <ZoomControlsF13 />
          <ToastsF13 />
          <SafetyBannerF13 />
        </div>
        {notebookOpen ? <NotebookPanelF13 /> : <div />}
      </div>
      <ActionPanelF13 />
      <DialogsF13 />
    </div>
  );
}
