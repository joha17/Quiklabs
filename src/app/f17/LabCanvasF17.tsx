import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F17Lab3D } from '../../engine/f17/F17Lab3D';
import type { F17Host } from '../../engine/f17/host';
import { goToStationF17, useF17 } from './store';
import { t } from '../i18n';
import { f17LiveFeedback } from './feedback';
import { f17NameTag } from './describe';
import { F17_STATIONS } from '../../practices/practice-f17/definition';
import { eyeTargetFor } from './LensF17';
import { launchDemoF17 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F17Scene = lazy(() => import('../../engine/f17/F17Scene').then((m) => ({ default: m.F17Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F17 y la conecta con el estado de la aplicación. */
export function LabCanvasF17() {
  const { t: tr } = useTranslation();
  const runtime = useF17((s) => s.runtime);
  const quality = useF17((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F17Host = {
      runtime,
      t,
      getSelected: () => useF17.getState().selected,
      select: (id) => useF17.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF17.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF17.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF17.getState().settings.reducedMotion,
      guidedHints: () => useF17.getState().settings.mode === 'GUIDED',
      showNames: () => useF17.getState().settings.showNames !== false,
      nameTag: (id) => f17NameTag(runtime.world, id),
      onHeldChange: (id) => useF17.getState().setHeld(id),
      onLens: (target) => useF17.getState().setSettings({ lens: target }),
    };
    const q = useF17.getState().settings.quality;
    const l = new F17Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF17.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF17.getState();
      if (st.runtime && !st.paused && !st.demo) f17LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF17.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF17.getState().demo) return;
    return launchDemoF17(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF17.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF17(F17_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF17.getState().selected));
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
      aria-label={tr('f17.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F17Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
