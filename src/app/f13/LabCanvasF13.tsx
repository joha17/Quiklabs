import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F13Lab3D } from '../../engine/f13/F13Lab3D';
import type { F13Host } from '../../engine/f13/host';
import { goToStationF13, useF13 } from './store';
import { t } from '../i18n';
import { f13LiveFeedback } from './feedback';
import { f13NameTag } from './describe';
import { F13_STATIONS } from '../../practices/practice-f13/definition';
import { eyeTargetFor } from './LensF13';
import { launchDemoF13 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F13Scene = lazy(() => import('../../engine/f13/F13Scene').then((m) => ({ default: m.F13Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F13 y la conecta con el estado de la aplicación. */
export function LabCanvasF13() {
  const { t: tr } = useTranslation();
  const runtime = useF13((s) => s.runtime);
  const quality = useF13((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F13Host = {
      runtime,
      t,
      getSelected: () => useF13.getState().selected,
      select: (id) => useF13.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF13.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF13.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF13.getState().settings.reducedMotion,
      guidedHints: () => useF13.getState().settings.mode === 'GUIDED',
      showNames: () => useF13.getState().settings.showNames !== false,
      nameTag: (id) => f13NameTag(runtime.world, id),
      onHeldChange: (id) => useF13.getState().setHeld(id),
      onLens: (target) => useF13.getState().setSettings({ lens: target }),
    };
    const q = useF13.getState().settings.quality;
    const l = new F13Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF13.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF13.getState();
      if (st.runtime && !st.paused && !st.demo) f13LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF13.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF13.getState().demo) return;
    return launchDemoF13(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF13.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF13(F13_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF13.getState().selected));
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
      aria-label={tr('f13.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F13Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
