import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F25Lab3D } from '../../engine/f25/F25Lab3D';
import type { F25Host } from '../../engine/f25/host';
import { goToStationF25, useF25 } from './store';
import { t } from '../i18n';
import { f25LiveFeedback } from './feedback';
import { f25NameTag } from './describe';
import { F25_STATIONS } from '../../practices/practice-f25/definition';
import { eyeTargetFor } from './LensF25';
import { launchDemoF25 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F25Scene = lazy(() => import('../../engine/f25/F25Scene').then((m) => ({ default: m.F25Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F25 y la conecta con el estado de la aplicación. */
export function LabCanvasF25() {
  const { t: tr } = useTranslation();
  const runtime = useF25((s) => s.runtime);
  const quality = useF25((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F25Host = {
      runtime,
      t,
      getSelected: () => useF25.getState().selected,
      select: (id) => useF25.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF25.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF25.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF25.getState().settings.reducedMotion,
      guidedHints: () => useF25.getState().settings.mode === 'GUIDED',
      showNames: () => useF25.getState().settings.showNames !== false,
      nameTag: (id) => f25NameTag(runtime.world, id),
      onHeldChange: (id) => useF25.getState().setHeld(id),
      onLens: (target) => useF25.getState().setSettings({ lens: target }),
    };
    const q = useF25.getState().settings.quality;
    const l = new F25Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF25.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF25.getState();
      if (st.runtime && !st.paused && !st.demo) f25LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF25.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF25.getState().demo) return;
    return launchDemoF25(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF25.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF25(F25_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF25.getState().selected));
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
      aria-label={tr('f25.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F25Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
