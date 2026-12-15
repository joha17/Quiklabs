import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F26Lab3D } from '../../engine/f26/F26Lab3D';
import type { F26Host } from '../../engine/f26/host';
import { goToStationF26, useF26 } from './store';
import { t } from '../i18n';
import { f26LiveFeedback } from './feedback';
import { f26NameTag } from './describe';
import { F26_STATIONS } from '../../practices/practice-f26/definition';
import { eyeTargetFor } from './LensF26';
import { launchDemoF26 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F26Scene = lazy(() => import('../../engine/f26/F26Scene').then((m) => ({ default: m.F26Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F26 y la conecta con el estado de la aplicación. */
export function LabCanvasF26() {
  const { t: tr } = useTranslation();
  const runtime = useF26((s) => s.runtime);
  const quality = useF26((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F26Host = {
      runtime,
      t,
      getSelected: () => useF26.getState().selected,
      select: (id) => useF26.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF26.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF26.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF26.getState().settings.reducedMotion,
      guidedHints: () => useF26.getState().settings.mode === 'GUIDED',
      showNames: () => useF26.getState().settings.showNames !== false,
      nameTag: (id) => f26NameTag(runtime.world, id),
      onHeldChange: (id) => useF26.getState().setHeld(id),
      onLens: (target) => useF26.getState().setSettings({ lens: target }),
    };
    const q = useF26.getState().settings.quality;
    const l = new F26Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF26.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF26.getState();
      if (st.runtime && !st.paused && !st.demo) f26LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF26.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF26.getState().demo) return;
    return launchDemoF26(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF26.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF26(F26_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF26.getState().selected));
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
      aria-label={tr('f26.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F26Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
