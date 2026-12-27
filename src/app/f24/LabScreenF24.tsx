import { useTranslation } from 'react-i18next';
import { useF24 } from './store';
import { HudF24 } from './HudF24';
import { LabCanvasF24 } from './LabCanvasF24';
import { ActionPanelF24 } from './ActionPanelF24';
import { NotebookPanelF24 } from './NotebookPanelF24';
import { DialogsF24 } from './DialogsF24';
import { LensF24, eyeTargetFor } from './LensF24';
import { ToastsF24 } from './ui';
import { DemoPanelF24 } from './demo/DemoPanelF24';
import { ModelChip, NamesToggle } from '../common/chrome';

function ZoomControlsF24() {
  const { t } = useTranslation();
  const stage = useF24((s) => s.stage);
  const cam = () => stage?.camera;
  return (
    <div className="zoom-ctrl" role="group" aria-label={t('cam.title')}>
      <button className="btn small" aria-label={t('cam.left')} title={`${t('cam.left')} (J)`} onClick={() => cam()?.orbit(0.3, 0)}>⟲</button>
      <button className="btn small" aria-label={t('cam.right')} title={`${t('cam.right')} (L)`} onClick={() => cam()?.orbit(-0.3, 0)}>⟳</button>
      <button className="btn small cam-tilt" aria-label={t('cam.up')} title={`${t('cam.up')} (I)`} onClick={() => cam()?.orbit(0, -0.15)}>▲</button>
      <button className="btn small cam-tilt" aria-label={t('cam.down')} title={`${t('cam.down')} (K)`} onClick={() => cam()?.orbit(0, 0.15)}>▼</button>
      <button className="btn small" aria-label={t('hud.zoomIn')} title={`${t('hud.zoomIn')} (+)`} onClick={() => cam()?.zoomBy(1.25)}>＋</button>
      <button className="btn small" aria-label={t('hud.zoomOut')} title={`${t('hud.zoomOut')} (−)`} onClick={() => cam()?.zoomBy(0.8)}>－</button>
      <button className="btn small" aria-label={t('f24.cam.eye')} title={`${t('f24.cam.eye')} (O)`} onClick={() => cam()?.eyeLevel(eyeTargetFor(useF24.getState().selected))}>👁</button>
      <button className="btn small" aria-label={t('cam.reset')} title={`${t('cam.reset')} (0)`} onClick={() => cam()?.reset()}>⌂</button>
      <NamesToggle />
    </div>
  );
}

/** Aviso de bloqueo de seguridad (desmontaje peligroso) o detención docente. */
function SafetyBannerF24() {
  const { t } = useTranslation();
  useF24((s) => s.version);
  const w = useF24((s) => s.runtime?.world);
  if (!w) return null;
  if (w.safety.stoppedByTeacher) return <div className="safety-banner critical" role="alert">⛔ {t('f24.safety.teacherStop')}</div>;
  if (!w.safety.block) return null;
  return <div className="safety-banner alert" role="alert">⚠ {t(`f24.safety.block.${w.safety.block.code}`)}</div>;
}

export function LabScreenF24() {
  const { t } = useTranslation();
  const notebookOpen = useF24((s) => s.notebookOpen);
  const paused = useF24((s) => s.paused);
  const demo = useF24((s) => !!s.demo);
  const sci = useF24((s) => s.runtime?.world.params.scientificMode ?? 'REALISTIC');
  return (
    <div className="lab">
      <a href="#actions" className="sr-only">{t('a11y.skip')}</a>
      <HudF24 />
      <div className="lab-main">
        <div />
        <div className={`canvas-wrap p3 p4 p5 p6 p10 p01 f24${demo ? ' demo' : ''}`}>
          <LabCanvasF24 />
          <ModelChip>{t(`f24.intro.sci.${sci}`)}</ModelChip>
          {paused && !demo && <div className="paused-badge" role="status">{t('hud.paused')}</div>}
          {demo && <DemoPanelF24 />}
          <LensF24 />
          <ZoomControlsF24 />
          <ToastsF24 />
          <SafetyBannerF24 />
        </div>
        {notebookOpen ? <NotebookPanelF24 /> : <div />}
      </div>
      <ActionPanelF24 />
      <DialogsF24 />
    </div>
  );
}
