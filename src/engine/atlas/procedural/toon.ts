/**
 * Estilo Toon3D del atlas: luz en cuatro bandas, línea de tinta en el borde, contorno por casco invertido y cortes con
 * tapa plana (las caras interiores se pintan sin luz, así un sólido cortado se ve macizo). Sin `transmission`, bloom ni SSAO.
 */
import * as THREE from 'three';

let ramp: THREE.DataTexture | null = null;
function gradient(): THREE.DataTexture {
  if (ramp) return ramp;
  ramp = new THREE.DataTexture(new Uint8Array([92, 160, 218, 255]), 4, 1, THREE.RedFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

export interface ToonOptions {
  /** Opacidad (1 = opaco). */
  op?: number;
  /** Cáscara translúcida: casi invisible de frente y visible en el borde. */
  ghost?: boolean;
  /** Fuerza de la línea de tinta en el borde (0–1). */
  ink?: number;
  /** Color de las caras interiores al cortar; por defecto, el color aclarado. */
  cap?: number;
  /** Fibras: líneas a lo largo de `uv.y`/posición con esta frecuencia (músculo, tendón, colágeno). */
  stripes?: number;
  stripeAxis?: 0 | 1 | 2;
  /** Luz propia (0–1). */
  glow?: number;
  vertexColors?: boolean;
  /** Dibuja solo la cara exterior (piezas pequeñas cerradas). */
  single?: boolean;
}

export type ToonMaterial = THREE.MeshToonMaterial & { userData: { u: { uGlow: { value: number }; uGlowC: { value: THREE.Color }; uDim: { value: number }; uCap: { value: THREE.Color }; uStripe: { value: number }; uSelf: { value: number } }; op: number; ghost: boolean; base: number } };

const FRAG = /* glsl */ `
  float aNV = abs( dot( normalize( normal ), normalize( vViewPosition ) ) );
  #ifdef ATLAS_STRIPES
    float aSt = sin( vAtlasP[ ATLAS_AXIS ] * uStripe ) * 0.5 + 0.5;
    gl_FragColor.rgb *= 0.86 + 0.18 * smoothstep( 0.25, 0.75, aSt );
  #endif
  if ( ! gl_FrontFacing && uCapOn > 0.5 ) gl_FragColor.rgb = uCap;
  else {
    gl_FragColor.rgb *= mix( 1.0, 0.42, ( 1.0 - smoothstep( 0.1, 0.34, aNV ) ) * uInk );
    gl_FragColor.rgb += uSelf * diffuseColor.rgb;
  }
  #ifdef ATLAS_GHOST
    gl_FragColor.a = clamp( gl_FragColor.a * ( 0.22 + 1.9 * pow( 1.0 - aNV, 2.2 ) ), 0.0, 1.0 );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 1.0 ), 0.25 * pow( 1.0 - aNV, 3.0 ) );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, uGlowC, uGlow * ( 0.25 + 0.75 * pow( 1.0 - aNV, 1.6 ) ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( dot( gl_FragColor.rgb, vec3( 0.3, 0.55, 0.15 ) ) * 0.55 + 0.05 ), uDim );
`;

export function toon(color: number, o: ToonOptions = {}): ToonMaterial {
  const op = o.op ?? 1;
  const transparent = op < 1 || !!o.ghost;
  const m = new THREE.MeshToonMaterial({
    color, gradientMap: gradient(), transparent, opacity: op, vertexColors: !!o.vertexColors,
    side: transparent || o.single ? THREE.FrontSide : THREE.DoubleSide, depthWrite: !transparent,
  }) as ToonMaterial;
  const cap = new THREE.Color(o.cap ?? color);
  if (o.cap === undefined) cap.lerp(new THREE.Color(0xffffff), 0.18);
  const u = {
    uGlow: { value: 0 }, uGlowC: { value: new THREE.Color(0xffd27a) }, uDim: { value: 0 }, uInk: { value: o.ink ?? 0.8 }, uCap: { value: cap },
    uCapOn: { value: transparent || o.single ? 0 : 1 }, uStripe: { value: o.stripes ?? 0 }, uSelf: { value: o.glow ?? 0 },
  };
  m.userData = { u, op, ghost: !!o.ghost, base: color };
  const stripes = !!o.stripes;
  const axis = o.stripeAxis ?? 0;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAtlasP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAtlasP = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vAtlasP; uniform float uGlow; uniform vec3 uGlowC; uniform float uDim; uniform float uInk; uniform vec3 uCap; uniform float uCapOn; uniform float uStripe; uniform float uSelf;
${stripes ? `#define ATLAS_STRIPES\n#define ATLAS_AXIS ${axis}` : ''}
${o.ghost ? '#define ATLAS_GHOST' : ''}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${FRAG}`);
  };
  m.customProgramCacheKey = () => `atlas:${stripes ? axis : '-'}:${o.ghost ? 1 : 0}`;
  return m;
}

/** Contorno: el mismo cuerpo, por detrás y ensanchado un grosor constante en pantalla. */
export const outlineUniforms = { uW: { value: 0.0036 }, uAspect: { value: 1.6 } };
let hull: THREE.MeshBasicMaterial | null = null;
export function outlineMaterial(): THREE.MeshBasicMaterial {
  if (hull) return hull;
  hull = new THREE.MeshBasicMaterial({ color: 0x0c1622, side: THREE.BackSide });
  hull.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, outlineUniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uW; uniform float uAspect;').replace('#include <project_vertex>', `#include <project_vertex>
      vec3 aN = normal;
      #ifdef USE_INSTANCING
        aN = mat3( instanceMatrix ) * aN;
      #endif
      vec3 aV = normalize( normalMatrix * aN );
      gl_Position.xy += normalize( aV.xy + vec2( 1e-5 ) ) * vec2( 1.0 / uAspect, 1.0 ) * uW * gl_Position.w * min( 1.0, length( aV.xy ) * 1.6 );`);
  };
  hull.customProgramCacheKey = () => 'atlas-hull';
  return hull;
}
