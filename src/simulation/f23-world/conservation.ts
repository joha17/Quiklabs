/**
 * Balances de F23 (§6, `conservation.ts` propio de la práctica):
 * - Masa: carro, imán y bobinas no cambian (la del imán astillado se considera dentro de la tolerancia).
 * - Energía: ΔK + ½Li² + Q_Joule + Q_roce + Q_golpes − W_mano = 0 desde la última reposición (`energy`).
 */
export { conservedTotalsF23, energyResidualF23, mechEnergyF23, totalMassF23 } from './world';
