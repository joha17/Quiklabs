/**
 * Evidencia de F29 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar la fuente o desmontar no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F29World } from '../../simulation/f29-world/types';
import { answered, answeredCountF29, isNum, CALC_FIELDS_F29, CALC_WITH_U_F29, type F29Notebook } from './notebook';
import { alignedF29, fresnelSetF29, imageSetF29, reflectSetF29, refractSetF29, validCriticalsF29 } from './expected-results';

export interface F29StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  /** Etapa 1: haz alineado con la línea 0° y potencia directa medida con el fotómetro en cero. */
  aligned: boolean;
  /** Etapa 2: tres pares incidente–reflejado en el espejo plano. */
  reflected: boolean;
  /** Etapa 3: tres pares incidente–refractado, el ángulo crítico y el reparto de Fresnel. */
  refracted: boolean;
  /** Etapa 4: tres imágenes nítidas del cóncavo y el convexo observado. */
  images: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F29StageFlags> = ['ppeReady', 'instrumentsInspected', 'aligned', 'reflected', 'refracted', 'images', 'stationClosed'];

export const INSPECT_REQUIRED_F29 = [
  'lamp01', 'platform01', 'mirror01', 'block01', 'detector01', 'meter01', 'bench01', 'holder01', 'concave01', 'convex01', 'lens01', 'screen01', 'objlamp01',
];

export function f29StageEvidence(w: F29World, nb: F29Notebook): F29StageFlags {
  const f = currentEvidenceF29(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF29(w: F29World, nb: F29Notebook): F29StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const C = nb.calc;
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F29.every(ins),
    aligned: !!w.evidence.detectorZeroed && alignedF29(w),
    reflected: reflectSetF29(w).length >= 3,
    refracted: refractSetF29(w).length >= 3 && validCriticalsF29(w).length >= 1 && fresnelSetF29(w),
    images: imageSetF29(w).length >= 3 && !!w.evidence.convexViewed,
    tables: nb.reflRows.filter((r) => r.iId && r.rId).length >= 3 && nb.refrRows.filter((r) => r.iId && r.tId && isNum(r.n)).length >= 3 && !!nb.critical.cId && isNum(nb.critical.n)
      && !!nb.fresnel.i0Id && !!nb.fresnel.irId && !!nb.fresnel.itId && isNum(nb.fresnel.R) && isNum(nb.fresnel.T)
      && nb.mirrorRows.filter((r) => r.oId && r.mId && r.sId && r.hId && isNum(r.f)).length >= 3,
    calculations: CALC_FIELDS_F29.every((k) => isNum(C[k].value)) && CALC_WITH_U_F29.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF29(nb) >= 3 && answered(nb.closure),
  };
}
