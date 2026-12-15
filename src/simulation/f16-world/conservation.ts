/**
 * Balances de F16 (§6, `conservation.ts` propio de la práctica): energía del sistema más el entorno. Cada flujo del
 * paso se aplica en pares (lo que sale de un cuerpo entra a otro o al entorno), así U − U₀ − Q_entrada + Q_salida = 0
 * al redondeo; la plancha y la fuente son entradas, la pérdida al aire, al hielo y el agua derramada o vaciada son
 * salidas. La masa de metal no cambia; la de agua solo por lo que se vierte, derrama o vacía.
 */
export { internalEnergyF16, energyResidualF16, conservedTotalsF16 } from './world';
