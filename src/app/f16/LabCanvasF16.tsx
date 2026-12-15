import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F16Lab3D } from '../../engine/f16/F16Lab3D';
import type { F16Host } from '../../engine/f16/host';
import { goToStationF16, useF16 } from './store';
import { t } from '../i18n';
import { f16LiveFeedback } from './feedback';
import { f16NameTag } from './describe';
import { F16_STATIONS } from '../../practices/practice-f16/definition';
import { eyeTargetFor } from './LensF16';
import { launchDemoF16 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F16Scene = lazy(() => import('../../engine/f16/F16Scene').then((m) => ({ default: m.F16Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F16 y la conecta con el estado de la aplicación. */
export function LabCanvasF16() {
  const { t: tr } = useTranslation();
  const runtime = useF16((s) => s.runtime);
  const quality = useF16((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F16Host = {
      runtime,
      t,
      getSelected: () => useF16.getState().selected,
      select: (id) => useF16.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF16.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF16.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF16.getState().settings.reducedMotion,
      guidedHints: () => useF16.getState().settings.mode === 'GUIDED',
      showNames: () => useF16.getState().settings.showNames !== false,
      nameTag: (id) => f16NameTag(runtime.world, id),
      onHeldChange: (id) => useF16.getState().setHeld(id),
      onLens: (target) => useF16.getState().setSettings({ lens: target }),
    };
    const q = useF16.getState().settings.quality;
    const l = new F16Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF16.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF16.getState();
      if (st.runtime && !st.paused && !st.demo) f16LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF16.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF16.getState().demo) return;
    return launchDemoF16(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF16.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF16(F16_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF16.getState().selected));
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
      aria-label={tr('f16.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F16Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
