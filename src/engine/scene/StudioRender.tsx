/**
 * Iluminación de estudio y oclusión ambiental compartida por todos los labs (vía `Lights` de LabScene).
 *
 * Frente a la luz pareja de `Lights` (mucho relleno y un sol casi cenital), aquí hay:
 *  - una luz principal más baja y de costado, con sombras suaves y largas que dan volumen;
 *  - un relleno frío y débil del lado opuesto, para que las sombras no queden negras;
 *  - una luz de contorno desde atrás que recorta las siluetas contra la pared;
 *  - oclusión ambiental (GTAO): oscurece donde una pieza toca la mesa o donde se juntan dos piezas.
 * El dominio no cambia: solo cambia cómo se ve.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { QUALITY, type QualityLevel } from '../quality';

export function StudioLights({ q, intensity = 1 }: { q: QualityLevel; intensity?: number }) {
  const keyL = useRef<THREE.DirectionalLight>(null);
  const rim = useRef<THREE.DirectionalLight>(null);
  const fill = useRef<THREE.DirectionalLight>(null);
  const { controls } = useThree() as unknown as { controls: { target: THREE.Vector3 } | null };
  const p = QUALITY[q];
  useFrame(() => {
    const t = controls?.target;
    if (!t) return;
    // Direcciones fijas respecto de la mesada (la sala mira hacia +z): principal desde la izquierda y algo de frente,
    // relleno desde la derecha, contorno desde la pared del fondo. Siguen al punto que mira la cámara.
    const place = (l: THREE.DirectionalLight | null, dx: number, dy: number, dz: number) => {
      if (!l) return;
      l.position.set(t.x + dx, t.y + dy, t.z + dz);
      l.target.position.copy(t);
      l.target.updateMatrixWorld();
    };
    place(keyL.current, -130, 105, 70);
    place(fill.current, 140, 45, 90);
    place(rim.current, 50, 95, -160);
  });
  const sm = Math.min(4096, p.shadowMapSize * 2);
  return (
    <>
      <hemisphereLight args={[0xf4f7ff, 0x5a5048, 0.12 * intensity]} />
      <directionalLight
        ref={keyL}
        color={0xfff3e6}
        intensity={2.6 * intensity}
        castShadow={p.shadows}
        shadow-mapSize={[sm, sm]}
        shadow-radius={6}
        shadow-blurSamples={16}
        shadow-camera-left={-120}
        shadow-camera-right={120}
        shadow-camera-top={100}
        shadow-camera-bottom={-100}
        shadow-camera-near={10}
        shadow-camera-far={500}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
      />
      <directionalLight ref={fill} color={0xd6e4ff} intensity={0.45 * intensity} />
      <directionalLight ref={rim} color={0xe8f0ff} intensity={1.6 * intensity} />
    </>
  );
}

/** GTAO que ignora lo transparente (vidrio, haces, abanicos): no deben sombrear lo que está detrás. */
class LabGTAOPass extends GTAOPass {
  private hidden: THREE.Object3D[] = [];
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, dt = 0, mask = false) {
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (o.visible && (o as THREE.Mesh).isMesh && m && !Array.isArray(m) && m.transparent) {
        o.visible = false;
        this.hidden.push(o);
      }
    });
    try {
      super.render(renderer, writeBuffer, readBuffer, dt, mask);
    } finally {
      for (const o of this.hidden) o.visible = true;
      this.hidden.length = 0;
    }
  }
}

/**
 * Toma el dibujo de la escena: escena → oclusión ambiental → salida (tono y sRGB). Solo en calidad MEDIA/ALTA; en
 * BAJA se dibuja como siempre.
 */
export function StudioComposer({ q }: { q: QualityLevel }) {
  const { gl, scene, camera, size } = useThree();
  const enabled = q !== 'LOW';
  const composer = useMemo(() => {
    if (!enabled) return null;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const c = new EffectComposer(gl, rt);
    c.addPass(new RenderPass(scene, camera));
    const ao = new LabGTAOPass(scene, camera, 1, 1);
    // La mezcla propia de GTAOPass aclaraba toda la imagen (velo); aquí solo calcula la oclusión y la mezcla es nuestra.
    ao.output = GTAOPass.OUTPUT.Off;
    ao.needsSwap = false;
    // Unidades en cm: radio de ~8 cm, alcanza el contacto pieza-mesa sin oscurecer la sala entera.
    ao.updateGtaoMaterial({ radius: 8, distanceExponent: 1.5, thickness: 6, scale: 1.4, samples: q === 'HIGH' ? 16 : 12 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    c.addPass(ao);
    const blend = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, tAO: { value: ao.pdRenderTarget.texture }, strength: { value: 0.9 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D tAO; uniform float strength; varying vec2 vUv;
        void main() { vec4 c = texture2D(tDiffuse, vUv); float ao = texture2D(tAO, vUv).r; gl_FragColor = vec4(c.rgb * mix(1.0, pow(ao, 1.6), strength), c.a); }`,
    });
    // ShaderPass clona los uniformes (y con ellos la textura): se vuelve a enlazar la del render target.
    blend.uniforms.tAO.value = ao.pdRenderTarget.texture;
    c.addPass(blend);
    c.addPass(new OutputPass());
    return c;
  }, [enabled, gl, scene, camera, q]);
  useEffect(() => {
    if (!composer) return;
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size]);
  useEffect(() => () => composer?.dispose(), [composer]);
  useFrame((_, dt) => {
    if (!composer) return;
    composer.render(dt);
  }, enabled ? 1 : 0);
  return null;
}
