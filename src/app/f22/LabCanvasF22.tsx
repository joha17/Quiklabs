import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F22Lab3D } from '../../engine/f22/F22Lab3D';
import type { F22Host } from '../../engine/f22/host';
import { goToStationF22, useF22 } from './store';
import { t } from '../i18n';
import { f22LiveFeedback } from './feedback';
import { f22NameTag } from './describe';
import { F22_STATIONS } from '../../practices/practice-f22/definition';
import { eyeTargetFor } from './LensF22';
import { launchDemoF22 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F22Scene = lazy(() => import('../../engine/f22/F22Scene').then((m) => ({ default: m.F22Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F22 y la conecta con el estado de la aplicación. */
export function LabCanvasF22() {
  const { t: tr } = useTranslation();
  const runtime = useF22((s) => s.runtime);
  const quality = useF22((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F22Host = {
      runtime,
      t,
      getSelected: () => useF22.getState().selected,
      select: (id) => useF22.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF22.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF22.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF22.getState().settings.reducedMotion,
      guidedHints: () => useF22.getState().settings.mode === 'GUIDED',
      showNames: () => useF22.getState().settings.showNames !== false,
      nameTag: (id) => f22NameTag(runtime.world, id),
      onHeldChange: (id) => useF22.getState().setHeld(id),
      onLens: (target) => useF22.getState().setSettings({ lens: target }),
    };
    const q = useF22.getState().settings.quality;
    const l = new F22Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF22.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF22.getState();
      if (st.runtime && !st.paused && !st.demo) f22LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF22.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF22.getState().demo) return;
    return launchDemoF22(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF22.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF22(F22_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF22.getState().selected));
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
      aria-label={tr('f22.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F22Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
