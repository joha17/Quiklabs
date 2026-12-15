import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F20Lab3D } from '../../engine/f20/F20Lab3D';
import type { F20Host } from '../../engine/f20/host';
import { goToStationF20, useF20 } from './store';
import { t } from '../i18n';
import { f20LiveFeedback } from './feedback';
import { f20NameTag } from './describe';
import { F20_STATIONS } from '../../practices/practice-f20/definition';
import { eyeTargetFor } from './LensF20';
import { launchDemoF20 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F20Scene = lazy(() => import('../../engine/f20/F20Scene').then((m) => ({ default: m.F20Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F20 y la conecta con el estado de la aplicación. */
export function LabCanvasF20() {
  const { t: tr } = useTranslation();
  const runtime = useF20((s) => s.runtime);
  const quality = useF20((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F20Host = {
      runtime,
      t,
      getSelected: () => useF20.getState().selected,
      select: (id) => useF20.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF20.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF20.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF20.getState().settings.reducedMotion,
      guidedHints: () => useF20.getState().settings.mode === 'GUIDED',
      showNames: () => useF20.getState().settings.showNames !== false,
      nameTag: (id) => f20NameTag(runtime.world, id),
      onHeldChange: (id) => useF20.getState().setHeld(id),
      onLens: (target) => useF20.getState().setSettings({ lens: target }),
    };
    const q = useF20.getState().settings.quality;
    const l = new F20Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF20.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF20.getState();
      if (st.runtime && !st.paused && !st.demo) f20LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF20.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF20.getState().demo) return;
    return launchDemoF20(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF20.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF20(F20_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF20.getState().selected));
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
      aria-label={tr('f20.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F20Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
