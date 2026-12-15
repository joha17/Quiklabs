import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F21Lab3D } from '../../engine/f21/F21Lab3D';
import type { F21Host } from '../../engine/f21/host';
import { goToStationF21, useF21 } from './store';
import { t } from '../i18n';
import { f21LiveFeedback } from './feedback';
import { f21NameTag } from './describe';
import { F21_STATIONS } from '../../practices/practice-f21/definition';
import { eyeTargetFor } from './LensF21';
import { launchDemoF21 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F21Scene = lazy(() => import('../../engine/f21/F21Scene').then((m) => ({ default: m.F21Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F21 y la conecta con el estado de la aplicación. */
export function LabCanvasF21() {
  const { t: tr } = useTranslation();
  const runtime = useF21((s) => s.runtime);
  const quality = useF21((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F21Host = {
      runtime,
      t,
      getSelected: () => useF21.getState().selected,
      select: (id) => useF21.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF21.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF21.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF21.getState().settings.reducedMotion,
      guidedHints: () => useF21.getState().settings.mode === 'GUIDED',
      showNames: () => useF21.getState().settings.showNames !== false,
      nameTag: (id) => f21NameTag(runtime.world, id),
      onHeldChange: (id) => useF21.getState().setHeld(id),
      onLens: (target) => useF21.getState().setSettings({ lens: target }),
    };
    const q = useF21.getState().settings.quality;
    const l = new F21Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF21.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF21.getState();
      if (st.runtime && !st.paused && !st.demo) f21LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF21.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF21.getState().demo) return;
    return launchDemoF21(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF21.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF21(F21_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF21.getState().selected));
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
      aria-label={tr('f21.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F21Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
