import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F28Lab3D } from '../../engine/f28/F28Lab3D';
import type { F28Host } from '../../engine/f28/host';
import { goToStationF28, useF28 } from './store';
import { t } from '../i18n';
import { f28LiveFeedback } from './feedback';
import { f28NameTag } from './describe';
import { F28_STATIONS } from '../../practices/practice-f28/definition';
import { eyeTargetFor } from './LensF28';
import { launchDemoF28 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F28Scene = lazy(() => import('../../engine/f28/F28Scene').then((m) => ({ default: m.F28Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F28 y la conecta con el estado de la aplicación. */
export function LabCanvasF28() {
  const { t: tr } = useTranslation();
  const runtime = useF28((s) => s.runtime);
  const quality = useF28((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F28Host = {
      runtime,
      t,
      getSelected: () => useF28.getState().selected,
      select: (id) => useF28.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF28.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF28.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF28.getState().settings.reducedMotion,
      guidedHints: () => useF28.getState().settings.mode === 'GUIDED',
      showNames: () => useF28.getState().settings.showNames !== false,
      nameTag: (id) => f28NameTag(runtime.world, id),
      onHeldChange: (id) => useF28.getState().setHeld(id),
      onLens: (target) => useF28.getState().setSettings({ lens: target }),
    };
    const q = useF28.getState().settings.quality;
    const l = new F28Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF28.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF28.getState();
      if (st.runtime && !st.paused && !st.demo) f28LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF28.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF28.getState().demo) return;
    return launchDemoF28(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF28.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF28(F28_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF28.getState().selected));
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
      aria-label={tr('f28.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F28Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
