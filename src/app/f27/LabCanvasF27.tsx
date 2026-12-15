import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F27Lab3D } from '../../engine/f27/F27Lab3D';
import type { F27Host } from '../../engine/f27/host';
import { goToStationF27, useF27 } from './store';
import { t } from '../i18n';
import { f27LiveFeedback } from './feedback';
import { f27NameTag } from './describe';
import { F27_STATIONS } from '../../practices/practice-f27/definition';
import { eyeTargetFor } from './LensF27';
import { launchDemoF27 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F27Scene = lazy(() => import('../../engine/f27/F27Scene').then((m) => ({ default: m.F27Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F27 y la conecta con el estado de la aplicación. */
export function LabCanvasF27() {
  const { t: tr } = useTranslation();
  const runtime = useF27((s) => s.runtime);
  const quality = useF27((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F27Host = {
      runtime,
      t,
      getSelected: () => useF27.getState().selected,
      select: (id) => useF27.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF27.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF27.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF27.getState().settings.reducedMotion,
      guidedHints: () => useF27.getState().settings.mode === 'GUIDED',
      showNames: () => useF27.getState().settings.showNames !== false,
      nameTag: (id) => f27NameTag(runtime.world, id),
      onHeldChange: (id) => useF27.getState().setHeld(id),
      onLens: (target) => useF27.getState().setSettings({ lens: target }),
    };
    const q = useF27.getState().settings.quality;
    const l = new F27Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF27.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF27.getState();
      if (st.runtime && !st.paused && !st.demo) f27LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF27.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF27.getState().demo) return;
    return launchDemoF27(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF27.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF27(F27_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF27.getState().selected));
    else return;
    e.preventDefault();
  };
  const onKeyUp = (e: React.KeyboardEvent) => {
    if (lab && !lab.locked && lab.controller.onKeyUp()) e.preventDefault();
  };

  return (
    <div
      className="canvas-host"
      role="application"
      tabIndex={0}
      aria-label={tr('f27.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F27Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
