import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { F24Lab3D } from '../../engine/f24/F24Lab3D';
import type { F24Host } from '../../engine/f24/host';
import { goToStationF24, useF24 } from './store';
import { t } from '../i18n';
import { f24LiveFeedback } from './feedback';
import { f24NameTag } from './describe';
import { F24_STATIONS } from '../../practices/practice-f24/definition';
import { eyeTargetFor } from './LensF24';
import { launchDemoF24 } from './demo';

// La escena (R3F, drei y Rapier con su WASM) se descarga al entrar al laboratorio, no en el menú.
const F24Scene = lazy(() => import('../../engine/f24/F24Scene').then((m) => ({ default: m.F24Scene })));

const QUIET = new Set(['click', 'clink', 'metal']);

/** Monta la escena 3D de F24 y la conecta con el estado de la aplicación. */
export function LabCanvasF24() {
  const { t: tr } = useTranslation();
  const runtime = useF24((s) => s.runtime);
  const quality = useF24((s) => s.settings.quality);

  const lab = useMemo(() => {
    if (!runtime) return null;
    const host: F24Host = {
      runtime,
      t,
      getSelected: () => useF24.getState().selected,
      select: (id) => useF24.getState().select(id),
      notify: (level, key, params) => {
        const text = t(key, params);
        if (text !== key) useF24.getState().toast(level, text);
      },
      sound: (name) => {
        l.audio.play(name);
        if (!QUIET.has(name)) useF24.getState().caption(t(`p4.cap.${name}`));
      },
      reducedMotion: () => useF24.getState().settings.reducedMotion,
      guidedHints: () => useF24.getState().settings.mode === 'GUIDED',
      showNames: () => useF24.getState().settings.showNames !== false,
      nameTag: (id) => f24NameTag(runtime.world, id),
      onHeldChange: (id) => useF24.getState().setHeld(id),
      onLens: (target) => useF24.getState().setSettings({ lens: target }),
    };
    const q = useF24.getState().settings.quality;
    const l = new F24Lab3D(host, q && q !== 'AUTO' ? q : 'MEDIUM');
    return l;
  }, [runtime]);

  useEffect(() => {
    if (!lab) return;
    useF24.getState().setStage(lab);
    const live = setInterval(() => {
      const st = useF24.getState();
      if (st.runtime && !st.paused && !st.demo) f24LiveFeedback(st.runtime.world, st.settings.mode, st.attemptId, { ...st, stage: lab });
    }, 1000);
    return () => {
      clearInterval(live);
      useF24.getState().setStage(null);
    };
  }, [lab]);

  useEffect(() => {
    if (!lab || !useF24.getState().demo) return;
    return launchDemoF24(lab);
  }, [lab]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!lab || e.target !== e.currentTarget) return;
    if (!lab.locked && lab.controller.onKeyDown(e.key, e.shiftKey)) {
      e.preventDefault();
      useF24.getState().bump();
      return;
    }
    const cam = lab.camera;
    if (!cam) return;
    const k = e.key;
    const idx = '123456'.indexOf(k);
    if (idx >= 0) goToStationF24(F24_STATIONS[idx].id);
    else if (k === 'j' || k === 'J') cam.orbit(0.25, 0);
    else if (k === 'l' || k === 'L') cam.orbit(-0.25, 0);
    else if (k === 'i' || k === 'I') cam.orbit(0, -0.15);
    else if (k === 'k' || k === 'K') cam.orbit(0, 0.15);
    else if (k === '+' || k === '=') cam.zoomBy(1.25);
    else if (k === '-') cam.zoomBy(0.8);
    else if (k === '0') cam.reset();
    else if (k === 'o' || k === 'O') cam.eyeLevel(eyeTargetFor(useF24.getState().selected));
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
      aria-label={tr('f24.a11y.canvas')}
      aria-describedby="action-desc"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      data-testid="lab-canvas"
    >
      {lab && (
        <Suspense fallback={<div className="scene-loading" role="status">{tr('hint.loading3d')}</div>}>
          <F24Scene lab={lab} setting={quality} />
        </Suspense>
      )}
    </div>
  );
}
