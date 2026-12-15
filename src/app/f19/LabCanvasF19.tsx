import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F19Lab3D } from '../../engine/f19/F19Lab3D';
import type { F19Host } from '../../engine/f19/host';
import { goToStationF19, useF19 } from './store';
import { t } from '../i18n';
import { f19LiveFeedback } from './feedback';
import { f19NameTag } from './describe';
import { F19_STATIONS } from '../../practices/practice-f19/definition';
import { eyeTargetFor } from './LensF19';
import { launchDemoF19 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F19Scene = lazy(() => import('../../engine/f19/F19Scene').then((m) => ({ default: m.F19Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F19 y la conecta con el estado de la aplicación. */
export function LabCanvasF19() {
  const { t: tr } = useTranslation();
  const runtime = useF19((s) => s.runtime);
  const quality = useF19((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F19Host = {
      runtime,
      t,
      getSelected: () => useF19.getState().selected,
      select: (id) => useF19.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF19.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF19.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF19.getState().settings.reducedMotion,
      guidedHints: () => useF19.getState().settings.mode === 'GUIDED',
      showNames: () => useF19.getState().settings.showNames !== false,
      nameTag: (id) => f19NameTag(runtime.world, id),
      onHeldChange: (id) => useF19.getState().setHeld(id),
      onLens: (target) => useF19.getState().setSettings({ lens: target }),
    };
    const q = useF19.getState().settings.quality;
    const l = new F19Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF19.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF19.getState();
      if (st.runtime && !st.paused && !st.demo) f19LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF19.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF19.getState().demo) return;
    return launchDemoF19(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF19.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF19(F19_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF19.getState().selected));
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
      aria-label={tr('f19.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F19Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
