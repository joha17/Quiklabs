import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F18Lab3D } from '../../engine/f18/F18Lab3D';
import type { F18Host } from '../../engine/f18/host';
import { goToStationF18, useF18 } from './store';
import { t } from '../i18n';
import { f18LiveFeedback } from './feedback';
import { f18NameTag } from './describe';
import { F18_STATIONS } from '../../practices/practice-f18/definition';
import { eyeTargetFor } from './LensF18';
import { launchDemoF18 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F18Scene = lazy(() => import('../../engine/f18/F18Scene').then((m) => ({ default: m.F18Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F18 y la conecta con el estado de la aplicación. */
export function LabCanvasF18() {
  const { t: tr } = useTranslation();
  const runtime = useF18((s) => s.runtime);
  const quality = useF18((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F18Host = {
      runtime,
      t,
      getSelected: () => useF18.getState().selected,
      select: (id) => useF18.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF18.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF18.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF18.getState().settings.reducedMotion,
      guidedHints: () => useF18.getState().settings.mode === 'GUIDED',
      showNames: () => useF18.getState().settings.showNames !== false,
      nameTag: (id) => f18NameTag(runtime.world, id),
      onHeldChange: (id) => useF18.getState().setHeld(id),
      onLens: (target) => useF18.getState().setSettings({ lens: target }),
    };
    const q = useF18.getState().settings.quality;
    const l = new F18Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF18.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF18.getState();
      if (st.runtime && !st.paused && !st.demo) f18LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF18.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF18.getState().demo) return;
    return launchDemoF18(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF18.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF18(F18_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF18.getState().selected));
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
      aria-label={tr('f18.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F18Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
