import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F15Lab3D } from '../../engine/f15/F15Lab3D';
import type { F15Host } from '../../engine/f15/host';
import { goToStationF15, useF15 } from './store';
import { t } from '../i18n';
import { f15LiveFeedback } from './feedback';
import { f15NameTag } from './describe';
import { F15_STATIONS } from '../../practices/practice-f15/definition';
import { eyeTargetFor } from './LensF15';
import { launchDemoF15 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F15Scene = lazy(() => import('../../engine/f15/F15Scene').then((m) => ({ default: m.F15Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F15 y la conecta con el estado de la aplicación. */
export function LabCanvasF15() {
  const { t: tr } = useTranslation();
  const runtime = useF15((s) => s.runtime);
  const quality = useF15((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F15Host = {
      runtime,
      t,
      getSelected: () => useF15.getState().selected,
      select: (id) => useF15.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF15.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF15.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF15.getState().settings.reducedMotion,
      guidedHints: () => useF15.getState().settings.mode === 'GUIDED',
      showNames: () => useF15.getState().settings.showNames !== false,
      nameTag: (id) => f15NameTag(runtime.world, id),
      onHeldChange: (id) => useF15.getState().setHeld(id),
      onLens: (target) => useF15.getState().setSettings({ lens: target }),
    };
    const q = useF15.getState().settings.quality;
    const l = new F15Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF15.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF15.getState();
      if (st.runtime && !st.paused && !st.demo) f15LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF15.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF15.getState().demo) return;
    return launchDemoF15(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF15.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF15(F15_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF15.getState().selected));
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
      aria-label={tr('f15.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F15Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
