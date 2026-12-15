import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F29Lab3D } from '../../engine/f29/F29Lab3D';
import type { F29Host } from '../../engine/f29/host';
import { goToStationF29, useF29 } from './store';
import { t } from '../i18n';
import { f29LiveFeedback } from './feedback';
import { f29NameTag } from './describe';
import { F29_STATIONS } from '../../practices/practice-f29/definition';
import { eyeTargetFor } from './LensF29';
import { launchDemoF29 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F29Scene = lazy(() => import('../../engine/f29/F29Scene').then((m) => ({ default: m.F29Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F29 y la conecta con el estado de la aplicación. */
export function LabCanvasF29() {
  const { t: tr } = useTranslation();
  const runtime = useF29((s) => s.runtime);
  const quality = useF29((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F29Host = {
      runtime,
      t,
      getSelected: () => useF29.getState().selected,
      select: (id) => useF29.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF29.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF29.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF29.getState().settings.reducedMotion,
      guidedHints: () => useF29.getState().settings.mode === 'GUIDED',
      showNames: () => useF29.getState().settings.showNames !== false,
      nameTag: (id) => f29NameTag(runtime.world, id),
      onHeldChange: (id) => useF29.getState().setHeld(id),
      onLens: (target) => useF29.getState().setSettings({ lens: target }),
    };
    const q = useF29.getState().settings.quality;
    const l = new F29Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF29.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF29.getState();
      if (st.runtime && !st.paused && !st.demo) f29LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF29.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF29.getState().demo) return;
    return launchDemoF29(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF29.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF29(F29_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF29.getState().selected));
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
      aria-label={tr('f29.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F29Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
