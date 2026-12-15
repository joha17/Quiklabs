import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F30Lab3D } from '../../engine/f30/F30Lab3D';
import type { F30Host } from '../../engine/f30/host';
import { goToStationF30, useF30 } from './store';
import { t } from '../i18n';
import { f30LiveFeedback } from './feedback';
import { f30NameTag } from './describe';
import { F30_STATIONS } from '../../practices/practice-f30/definition';
import { eyeTargetFor } from './LensF30';
import { launchDemoF30 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F30Scene = lazy(() => import('../../engine/f30/F30Scene').then((m) => ({ default: m.F30Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F30 y la conecta con el estado de la aplicación. */
export function LabCanvasF30() {
  const { t: tr } = useTranslation();
  const runtime = useF30((s) => s.runtime);
  const quality = useF30((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F30Host = {
      runtime,
      t,
      getSelected: () => useF30.getState().selected,
      select: (id) => useF30.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF30.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF30.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF30.getState().settings.reducedMotion,
      guidedHints: () => useF30.getState().settings.mode === 'GUIDED',
      showNames: () => useF30.getState().settings.showNames !== false,
      nameTag: (id) => f30NameTag(runtime.world, id),
      onHeldChange: (id) => useF30.getState().setHeld(id),
      onLens: (target) => useF30.getState().setSettings({ lens: target }),
    };
    const q = useF30.getState().settings.quality;
    const l = new F30Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF30.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF30.getState();
      if (st.runtime && !st.paused && !st.demo) f30LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF30.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF30.getState().demo) return;
    return launchDemoF30(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF30.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF30(F30_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF30.getState().selected));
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
      aria-label={tr('f30.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F30Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
