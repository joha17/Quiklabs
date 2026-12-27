/**
 * Materiales realistas del atlas: tejido húmedo, hueso, músculo y membranas con luz física. El detalle fino (poros,
 * vetas, manchas y fibras) se calcula en el sombreador a partir de la posición, sin texturas que descargar.
 * Los cortes llevan tapa: las caras interiores se pintan como la sección del tejido, así un sólido cortado se ve macizo.
 */
import * as THREE from 'three';

export type Look = 'organ' | 'bone' | 'skin' | 'muscle' | 'cell' | 'plain';

export interface TissueOptions {
  /** Opacidad (1 = opaco). */
  op?: number;
  /** Cáscara translúcida: casi invisible de frente y visible en el borde. */
  ghost?: boolean;
  /** Tipo de superficie. Si falta, se deduce del color y de las fibras. */
  look?: Look;
  /** Color de la sección al cortar; por defecto, el color aclarado. */
  cap?: number;
  /** Fibras: líneas a lo largo de un eje con esta frecuencia (músculo, tendón, colágeno). */
  stripes?: number;
  stripeAxis?: 0 | 1 | 2;
  /** Luz propia (0–1). */
  glow?: number;
  vertexColors?: boolean;
  /** Dibuja solo la cara exterior (piezas pequeñas cerradas). */
  single?: boolean;
  /** Malla de un modelo real: trae sombra propia, mezcla de tonos y dirección de fibras por vértice. */
  model?: boolean;
  /** Las fibras del modelo cambian de dirección dentro de un mismo músculo. */
  flow?: boolean;
  /** Segundo y tercer tono del modelo (dientes, discos, tendón; membranas, venas…). */
  tones?: [number, number?];
}

export type TissueMaterial = THREE.MeshPhysicalMaterial & { userData: { u: { uGlow: { value: number }; uGlowC: { value: THREE.Color }; uCap: { value: THREE.Color }; uStripe: { value: number }; uSelf: { value: number } }; op: number; ghost: boolean; base: number; look: Look } };

/** Comunes a toda la vista: tamaño del detalle y nivel (0 = sin relieve fino, para calidad Baja). */
export const tissueUniforms = { uFreq: { value: 1 }, uFine: { value: 1 } };

/** Rugosidad, barniz húmedo, relieve, manchas y vasos superficiales de cada tejido. */
const LOOKS: Record<Look, { rough: number; coat: number; bump: number; mottle: number; veins: number; sss: number }> = {
  organ: { rough: 0.5, coat: 0.55, bump: 0.34, mottle: 0.3, veins: 0.32, sss: 0.2 },
  bone: { rough: 0.72, coat: 0.06, bump: 0.3, mottle: 0.26, veins: 0, sss: 0.07 },
  skin: { rough: 0.6, coat: 0.06, bump: 0.035, mottle: 0.05, veins: 0, sss: 0.2 },
  muscle: { rough: 0.5, coat: 0.4, bump: 0.26, mottle: 0.26, veins: 0.08, sss: 0.14 },
  cell: { rough: 0.38, coat: 0.45, bump: 0.12, mottle: 0.12, veins: 0, sss: 0.24 },
  plain: { rough: 0.6, coat: 0, bump: 0, mottle: 0, veins: 0, sss: 0 },
};

const HEAD = /* glsl */ `
varying vec3 vAtlasP; varying vec3 vAtlasN;
uniform float uGlow; uniform vec3 uGlowC; uniform vec3 uCap; uniform float uCapOn; uniform float uStripe; uniform float uSelf;
uniform float uFreq; uniform float uFine; uniform float uBump; uniform float uMottle; uniform float uVeins; uniform float uSss;
uniform mat3 normalMatrix;
#ifdef ATLAS_MODEL
  varying vec2 vTone; varying vec3 vFib; uniform vec3 uToneA; uniform vec3 uToneB;
#endif
float aHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
// Ruido de valor con su gradiente: una sola evaluación da manchas y relieve.
vec4 aNoise( vec3 x ) {
  vec3 i = floor( x ); vec3 w = fract( x );
  vec3 u = w * w * w * ( w * ( w * 6.0 - 15.0 ) + 10.0 );
  vec3 du = 30.0 * w * w * ( w * ( w - 2.0 ) + 1.0 );
  float a = aHash( i ), b = aHash( i + vec3( 1, 0, 0 ) ), c = aHash( i + vec3( 0, 1, 0 ) ), d = aHash( i + vec3( 1, 1, 0 ) );
  float e = aHash( i + vec3( 0, 0, 1 ) ), f = aHash( i + vec3( 1, 0, 1 ) ), g = aHash( i + vec3( 0, 1, 1 ) ), h = aHash( i + vec3( 1 ) );
  float k0 = a, k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + g, k6 = a - b - e + f, k7 = - a + b + c - d + e - f - g + h;
  return vec4( - 1.0 + 2.0 * ( k0 + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z ),
    2.0 * du * vec3( k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y ) );
}
float aMott; float aVein; float aFib;
`;

/** Color: manchas, vasos finos y fibras, antes de iluminar. */
const COLOR = /* glsl */ `
  vec3 aQ = vAtlasP * uFreq;
  vec4 aN1 = aNoise( aQ * 1.7 );
  vec4 aN2 = aNoise( aQ * 6.3 + 11.0 );
  aMott = aN1.x * 0.62 + aN2.x * 0.38;
  aVein = 0.0; aFib = 0.0;
  #ifdef ATLAS_MODEL
    diffuseColor.rgb = vTone.y < 0.5 ? mix( diffuseColor.rgb, uToneA, vTone.y * 2.0 ) : mix( uToneA, uToneB, vTone.y * 2.0 - 1.0 );
    // El fondo de los pliegues recibe menos luz y la que llega ya viene teñida por el tejido.
    diffuseColor.rgb *= mix( vec3( vTone.x ), vec3( 1.0 ), ( 1.0 - vTone.x ) * vec3( 0.3, 0.12, 0.1 ) );
  #endif
  diffuseColor.rgb *= 1.0 + uMottle * aMott;
  #ifdef ATLAS_VEINS
    float aRv = 1.0 - abs( aNoise( aQ * 1.35 + aN1.yzw * 0.16 + 5.0 ).x );
    aVein = smoothstep( 0.93, 0.995, aRv );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.62, 0.26, 0.3 ), aVein * uVeins );
  #endif
  #ifdef ATLAS_STRIPES
    float aPh = vAtlasP[ ATLAS_AXIS ] * uStripe * 2.6 + aN1.x * 2.6;
    aFib = sin( aPh ) * 0.6 + sin( aPh * 2.7 + aN2.x * 2.0 ) * 0.4;
    diffuseColor.rgb *= 0.93 + 0.1 * aFib;
  #endif
  #ifdef ATLAS_FIBRES
    // Fascículos: ruido muy estirado a lo largo del músculo.
    vec3 aFd = normalize( vFib + 1e-5 );
    #ifdef ATLAS_FLOW
      // Fibras que giran (abanicos, anillos): se promedia el ruido siguiendo la fibra, porque estirarlo sobre un eje cambiante lo rompe.
      vec4 aF1 = vec4( 0.0 ); vec4 aF2 = vec4( 0.0 );
      for ( int i = - 3; i <= 3; i ++ ) {
        vec3 aFq = vAtlasP + aFd * float( i ) * 0.16;
        aF1 += aNoise( aFq * 5.2 + 3.0 ) * 0.3;
        aF2 += aNoise( aFq * 12.5 + 9.0 ) * 0.36;
      }
    #else
      vec3 aFq = vAtlasP - aFd * dot( vAtlasP, aFd ) * 0.94;
      vec4 aF1 = aNoise( aFq * 5.2 + 3.0 );
      vec4 aF2 = aNoise( aFq * 12.5 + 9.0 );
    #endif
    aFib = aF1.x * 0.62 + aF2.x * 0.5;
    diffuseColor.rgb *= 1.0 + aFib * mix( 0.24, 0.1, min( 1.0, vTone.y * 2.0 ) );
  #endif
`;

const NORMAL = /* glsl */ `
  #ifdef ATLAS_FINE
    vec3 aG = ( aN1.yzw * 0.5 + aN2.yzw * 0.42 + aNoise( aQ * 19.0 ).yzw * 0.2 ) * uBump;
    #ifdef ATLAS_STRIPES
      aG[ ATLAS_AXIS ] += cos( aPh ) * 0.34 + cos( aPh * 2.7 ) * 0.2;
    #endif
    #ifdef ATLAS_FIBRES
      vec3 aFg = aF1.yzw * 0.55 + aF2.yzw * 0.4;
      aG = aG * 0.4 + ( aFg - aFd * dot( aFg, aFd ) ) * 0.42;
    #endif
    aG -= vAtlasN * dot( aG, vAtlasN );
    // Lejos, el relieve se apaga antes de volverse ruido.
    float aFade = 1.0 - smoothstep( 0.12, 0.55, length( fwidth( aQ ) ) * 6.0 );
    normal = normalize( normal - normalize( normalMatrix * aG + 1e-6 ) * length( aG ) * 0.55 * aFade * uFine );
    #ifdef USE_CLEARCOAT
      clearcoatNormal = normalize( mix( clearcoatNormal, normal, 0.55 ) );
    #endif
  #endif
`;

const FRAG = /* glsl */ `
  float aNV = abs( dot( normalize( normal ), normalize( vViewPosition ) ) );
  if ( ! gl_FrontFacing && uCapOn > 0.5 ) {
    // Sección del corte: tejido mate con grano, sin la luz de una superficie que no existe.
    gl_FragColor.rgb = uCap * ( 0.86 + 0.2 * aMott + 0.08 * aFib );
  } else {
    // La luz se reparte bajo la superficie: el borde y la sombra propia se tiñen, no se ennegrecen.
    gl_FragColor.rgb += diffuseColor.rgb * vec3( 1.0, 0.42, 0.32 ) * uSss * ( 0.35 + 0.65 * pow( 1.0 - aNV, 2.0 ) );
    gl_FragColor.rgb += uSelf * diffuseColor.rgb;
  }
  #ifdef ATLAS_GHOST
    gl_FragColor.a = clamp( gl_FragColor.a * ( 0.16 + 1.7 * pow( 1.0 - aNV, 2.4 ) ), 0.0, 1.0 );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, uGlowC, uGlow * ( 0.18 + 0.82 * pow( 1.0 - aNV, 1.8 ) ) );
`;

const HSL = { h: 0, s: 0, l: 0 };
/** Tejido probable según su color: claro y poco saturado es hueso, cartílago o tendón. */
function guess(c: THREE.Color, o: TissueOptions): Look {
  if (o.stripes) return 'muscle';
  if (o.single) return 'cell';
  c.getHSL(HSL, THREE.SRGBColorSpace);
  return HSL.l > 0.74 && HSL.h > 0.07 && HSL.h < 0.2 ? 'bone' : 'organ';
}
/** Los colores se definieron como tintas planas; con luz física se apagan un poco para parecer tejido. */
function natural(hex: number, look: Look): THREE.Color {
  const c = new THREE.Color(hex);
  if (look === 'plain' || hex === 0xffffff) return c;
  c.getHSL(HSL, THREE.SRGBColorSpace);
  // Verdes, azules y violetas no existen en un órgano: quedan como un tinte que aún distingue las regiones.
  const flesh = HSL.h < 0.1 || HSL.h > 0.92;
  const k = look === 'cell' ? 0.88 : flesh ? 0.74 : HSL.h < 0.17 ? 0.58 : 0.42;
  return c.setHSL(HSL.h, HSL.s * k, HSL.l * (look === 'bone' ? 0.93 : 0.9), THREE.SRGBColorSpace);
}

export function tissue(color: number, o: TissueOptions = {}): TissueMaterial {
  const op = o.op ?? 1;
  const transparent = op < 1 || !!o.ghost;
  const look = o.look ?? guess(new THREE.Color(color), o);
  const L = LOOKS[look];
  const m = new THREE.MeshPhysicalMaterial({
    color: natural(color, look), transparent, opacity: op, vertexColors: !!o.vertexColors, roughness: o.ghost ? 0.25 : L.rough, metalness: 0,
    clearcoat: L.coat, clearcoatRoughness: 0.32, envMapIntensity: 1,
    side: transparent || o.single ? THREE.FrontSide : THREE.DoubleSide, depthWrite: !transparent,
  }) as TissueMaterial;
  const cap = natural(o.cap ?? color, look);
  if (o.cap === undefined) cap.lerp(new THREE.Color(0xf3ddd2), 0.16);
  const u = {
    uGlow: { value: 0 }, uGlowC: { value: new THREE.Color(0xffd27a) }, uCap: { value: cap },
    uCapOn: { value: transparent || o.single ? 0 : 1 }, uStripe: { value: o.stripes ?? 0 }, uSelf: { value: o.glow ?? 0 },
    uBump: { value: L.bump }, uMottle: { value: L.mottle }, uVeins: { value: L.veins }, uSss: { value: L.sss },
    uToneA: { value: natural(o.tones?.[0] ?? 0xffffff, look) }, uToneB: { value: natural(o.tones?.[1] ?? o.tones?.[0] ?? 0xffffff, look) },
  };
  m.userData = { u, op, ghost: !!o.ghost, base: color, look };
  const stripes = !!o.stripes;
  const axis = o.stripeAxis ?? 0;
  const fibres = !!o.model && look === 'muscle';
  const veins = L.veins > 0 && !transparent;
  const fine = tissueUniforms.uFine.value > 0 && L.bump > 0 && !o.ghost;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, tissueUniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAtlasP; varying vec3 vAtlasN;${o.model ? '\nattribute vec2 aTone; attribute vec3 aFib3; varying vec2 vTone; varying vec3 vFib;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // Posición en unidades de la vista aunque la malla esté escalada; cada instancia lee otra zona del patrón.
        vec3 aS = vec3( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ), length( modelMatrix[ 2 ].xyz ) );
        vAtlasP = position * aS; vAtlasN = normal;
        ${o.model ? 'vTone = aTone; vFib = aFib3;' : ''}
        #ifdef USE_INSTANCING
          vAtlasP = position * aS * vec3( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ), length( instanceMatrix[ 2 ].xyz ) ) + fract( float( gl_InstanceID ) * vec3( 0.618, 0.414, 0.732 ) ) * 40.0;
        #endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
${o.model ? '#define ATLAS_MODEL' : ''}
${fibres ? '#define ATLAS_FIBRES' : ''}
${fibres && o.flow ? '#define ATLAS_FLOW' : ''}
${stripes ? `#define ATLAS_STRIPES\n#define ATLAS_AXIS ${axis}` : ''}
${o.ghost ? '#define ATLAS_GHOST' : ''}
${veins ? '#define ATLAS_VEINS' : ''}
${fine ? '#define ATLAS_FINE' : ''}
${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>\n${NORMAL}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${FRAG}`);
  };
  m.customProgramCacheKey = () => `tissue:${stripes ? axis : '-'}:${o.ghost ? 1 : 0}:${veins ? 1 : 0}:${fine ? 1 : 0}:${o.model ? 1 : 0}:${fibres ? (o.flow ? 2 : 1) : 0}`;
  return m;
}
