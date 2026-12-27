/** Pintor WebGL del escenario: lienzo de R3F que solo dibuja cuando algo cambia. */
import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { QUALITY, type QualityLevel } from '../quality';
import type { Stage } from './Stage';

export interface PaintStats { calls: number; triangles: number; ms: number }

function Painter({ stage, labels, onLost, onRestored, onStats }: { stage: Stage; labels: HTMLElement; onLost: () => void; onRestored: () => void; onStats: (s: PaintStats) => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const set = useThree((s) => s.set);
  const last = useRef(0);
  const cbs = useRef({ onLost, onRestored, onStats });
  useEffect(() => { cbs.current = { onLost, onRestored, onStats }; });

  useEffect(() => {
    const el = gl.domElement;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    // Reflejos de un estudio neutro: dan el brillo húmedo de los tejidos sin descargar imágenes.
    const pmrem = new THREE.PMREMGenerator(gl);
    const studio = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = studio.texture;
    scene.environmentIntensity = 0.5;
    set({ camera: stage.camera });
    scene.add(stage.camera, stage.ambient, stage.atlas.root);
    const off = [stage.attach(el, labels), stage.onInvalidate(() => invalidate())];
    const lost = (e: Event) => { e.preventDefault(); cbs.current.onLost(); };
    const back = () => { cbs.current.onRestored(); invalidate(); };
    el.addEventListener('webglcontextlost', lost);
    el.addEventListener('webglcontextrestored', back);
    invalidate();
    return () => {
      off.forEach((f) => f());
      scene.environment = null;
      studio.dispose();
      pmrem.dispose();
      scene.remove(stage.camera, stage.ambient, stage.atlas.root);
      el.removeEventListener('webglcontextlost', lost);
      el.removeEventListener('webglcontextrestored', back);
    };
  }, [gl, scene, stage, labels, invalidate, set]);

  useEffect(() => stage.resize(size.width, size.height), [stage, size]);

  useFrame((_, dt) => {
    const now = performance.now();
    const gap = now - last.current;
    last.current = now;
    const more = stage.tick(Math.min(dt, 0.05), now);
    gl.clippingPlanes = stage.atlas.clip ? [stage.atlas.clip] : [];
    // three.js anota las mallas que dan sombra con el número del fotograma siguiente. Si una vista se cierra y la que se abre
    // reutiliza esa malla, la da por subida y no la dibuja (la silueta desaparecía tras ver la piel). Un número más lo evita.
    gl.info.render.frame++;
    gl.render(scene, stage.camera);
    cbs.current.onStats({ calls: gl.info.render.calls, triangles: gl.info.render.triangles, ms: gap });
    if (more) invalidate();
    // Prioridad 1: este componente dibuja; R3F no repite el fotograma.
  }, 1);

  return null;
}

export function AtlasScene(p: { stage: Stage; labels: HTMLElement; quality: QualityLevel; onLost: () => void; onRestored: () => void; onStats: (s: PaintStats) => void }) {
  const q = QUALITY[p.quality];
  return (
    <Canvas frameloop="demand" dpr={[1, q.maxDpr]} gl={{ antialias: q.antialias, alpha: true, powerPreference: 'high-performance' }} style={{ touchAction: 'none' }} events={undefined}>
      <Painter stage={p.stage} labels={p.labels} onLost={p.onLost} onRestored={p.onRestored} onStats={p.onStats} />
    </Canvas>
  );
}
