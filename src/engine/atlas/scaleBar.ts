/** De la escena a la realidad: cuántos metros representa una unidad del visor y qué barra de escala cabe en pantalla. */
import { niceLength, roundLength, type Quantity } from '../../simulation/core/units';

/** `sizeM`: ancho físico de lo dibujado (0 = la vista mezcla escalas). `extent`: ancho en unidades de la escena. */
export const metersPerUnit = (sizeM: number, extent: number): number | null => (sizeM > 0 && extent > 0 ? sizeM / extent : null);

export interface ScaleBar extends Quantity { px: number }

/** Barra redonda (1, 2 o 5) de hasta `maxPx` píxeles a la distancia del punto de mira. */
export function scaleBar(mPerUnit: number | null, unitsPerPx: number, maxPx = 130): ScaleBar | null {
  if (mPerUnit === null || !(unitsPerPx > 0)) return null;
  const perPx = mPerUnit * unitsPerPx;
  const len = roundLength(perPx * maxPx);
  return len > 0 ? { ...niceLength(len), px: len / perPx } : null;
}
