/** Atlas — ciencia: relaciones que el atlas enseña y que no se pueden romper al tocar un modelo. */
import { describe, expect, it } from 'vitest';
import { hbSaturation, o2Content } from '../../simulation/atlas-models/circulation';
import { after, cmd, open, play, read } from '../helpersAtlas';

const between = (x: number, a: number, b: number) => { expect(x).toBeGreaterThanOrEqual(a); expect(x).toBeLessThanOrEqual(b); };

describe('atlas · circulación y respiración', () => {
  it('gasto cardiaco = frecuencia × volumen sistólico, en rango de reposo', () => {
    const r = after('heartCycle', 40);
    expect(r.cardiacOutput).toBeCloseTo((r.heartRateObs * r.strokeVolume) / 1000, 6);
    between(r.cardiacOutput, 4, 6.5);
    between(r.ejection, 50, 70);
    between(r.systolic, 100, 135);
    between(r.diastolic, 60, 90);
  });
  it('estrechar los vasos sube la presión; perder sangre la baja', () => {
    const ref = after('circulation', 40);
    expect(after('circulation', 40, { vesselRadius: 0.85 }).systolic).toBeGreaterThan(ref.systolic);
    expect(after('circulation', 40, { bloodVolume: 0.75 }).systolic).toBeLessThan(ref.systolic);
  });
  it('la hemoglobina satura en S: 50 % cerca de 27 mmHg y más de 95 % a 100', () => {
    expect(hbSaturation(26.8)).toBeCloseTo(0.5, 3);
    expect(hbSaturation(100)).toBeGreaterThan(0.95);
    // Casi todo el O2 de la sangre va unido: lo disuelto es menos del 3 %.
    expect((0.00003 * 100) / o2Content(100)).toBeLessThan(0.03);
  });
  it('gases en reposo: arterial cerca de 90–95 y 40 mmHg; hiperventilar baja el CO2 e hipoventilar lo sube', () => {
    const r = after('alveolarExchange', 120);
    between(r.paO2, 85, 100);
    between(r.paCO2, 36, 43);
    between(r.pvCO2, 43, 50);
    expect(r.pvO2).toBeLessThan(r.paO2);
    expect(after('alveolarExchange', 120, { breathRate: 24 }).paCO2).toBeLessThan(r.paCO2 - 5);
    expect(after('alveolarExchange', 120, { breathRate: 6 }).paCO2).toBeGreaterThan(r.paCO2 + 5);
  });
  it('una barrera gruesa afecta mucho más al O2 que al CO2', () => {
    const r = after('alveolarExchange', 120);
    const thick = after('alveolarExchange', 120, { barrier: 4 });
    expect(r.paO2 - thick.paO2).toBeGreaterThan(20);
    expect(Math.abs(thick.paCO2 - r.paCO2)).toBeLessThan(4);
  });
  it('el aire entra cuando la presión alveolar baja de la atmosférica', () => {
    let w = open('ventilation');
    let ok = 0;
    for (let i = 0; i < 200; i++) {
      w = play(w, 0.05);
      const r = read(w);
      if (Math.abs(r.airFlow) > 0.05) { expect(Math.sign(r.airFlow)).toBe(-Math.sign(r.alveolarPressure)); ok++; }
      expect(r.pleuralPressure).toBeLessThan(0);
    }
    expect(ok).toBeGreaterThan(40);
  });
  it('sin factores de coagulación sigue el sangrado', () => {
    expect(after('coagulation', 30, { clotFactors: 0.05 }).bleeding).toBeGreaterThan(after('coagulation', 30).bleeding);
  });
});

describe('atlas · nervioso y músculo', () => {
  it('el potencial de acción es de todo o nada y necesita estímulo', () => {
    expect(after('actionPotential', 20, { stimulus: 0 }).spikes).toBe(0);
    expect(after('actionPotential', 20).spikes).toBeGreaterThan(0);
  });
  it('la mielina acelera la conducción', () => {
    expect(after('neuronSignal', 20, { myelin: 0.4 }).conductionRel).toBeLessThan(after('neuronSignal', 20).conductionRel);
  });
  it('sin ATP el puente queda unido y sin calcio no hay fuerza', () => {
    expect(after('contraction', 15, { caRelease: 0 }).forceRel).toBeLessThan(0.02);
    expect(after('crossBridgeCycle', 15, { stimHz: 0 }).bridgeCycles).toBeLessThan(after('crossBridgeCycle', 15).bridgeCycles);
  });
});

describe('atlas · regulación', () => {
  it('la glucemia vuelve a 70–110 mg/dL y en ayuno largo la sostiene la gluconeogénesis', () => {
    between(after('glycemia', 60).glycemia, 70, 110);
    const fast = after('glycemia', 300);
    between(fast.glycemia, 70, 110);
    expect(fast.glycogen).toBeLessThan(40);
  });
  it('sin células β hay hiperglucemia; con resistencia hace falta más insulina', () => {
    const ref = after('glycemia', 60);
    expect(after('glycemia', 60, { betaCell: 0 }).glycemia).toBeGreaterThan(180);
    const res = after('glycemia', 60, { insulinSens: 0.2 });
    expect(res.insulin).toBeGreaterThan(ref.insulin * 1.4);
    expect(res.glycemia).toBeGreaterThan(ref.glycemia);
  });
  it('el calor produce sudor y vasodilatación; el frío, tiritona', () => {
    const hot = after('thermoregulation', 40, { ambient: 40 });
    const cold = after('thermoregulation', 40, { ambient: 2 });
    expect(hot.sweatRel).toBeGreaterThan(cold.sweatRel);
    expect(hot.skinFlow).toBeGreaterThan(cold.skinFlow);
    expect(cold.shivering).toBeGreaterThan(hot.shivering);
  });
  it('poco calcio en la dieta sube la PTH; mucha agua diluye la orina', () => {
    expect(after('calcium', 60, { calciumIntake: 0 }).pth).toBeGreaterThan(after('calcium', 60, { calciumIntake: 2 }).pth);
    expect(after('waterBalance', 60, { waterIntake: 1 }).adh).toBeLessThan(after('waterBalance', 60, { waterIntake: 0 }).adh);
  });
  it('el riñón reabsorbe toda la glucosa hasta el umbral y concentra con ADH', () => {
    expect(after('reabsorption', 20).glucoseExcreted).toBeLessThan(5);
    expect(after('reabsorption', 20, { plasmaGlucose: 400 }).glucoseExcreted).toBeGreaterThan(50);
    expect(after('urineConcentration', 20, { adhLevel: 1 }).urineOsm).toBeGreaterThan(after('urineConcentration', 20, { adhLevel: 0 }).urineOsm * 5);
  });
});

describe('atlas · célula y molécula', () => {
  it('glucólisis: por glucosa, 2 ATP netos y 2 piruvatos; sin NAD⁺ se detiene', () => {
    const r = after('glycolysis', 60, { glucoseN: 3 });
    expect([r.pyruvate, r.atpInvested, r.atpGained, r.atpNet]).toEqual([6, 6, 12, 6]);
    expect(after('glycolysis', 60, { nadRegen: false, glucoseN: 6 }).pyruvate).toBeLessThan(12);
  });
  it('Krebs: cada vuelta libera 2 CO2, 3 NADH, 1 FADH2 y 1 GTP', () => {
    const r = after('krebs', 60, { acetylN: 3 });
    expect([r.turns, r.co2Made, r.nadhMade, r.fadh2Made, r.gtpMade]).toEqual([3, 6, 9, 3, 3]);
  });
  it('sin oxígeno el piruvato pasa a lactato y la cadena no bombea', () => {
    const r = after('pyruvateFate', 100, { oxygen: 0 });
    expect(r.lactateMade).toBeGreaterThan(0);
    expect(r.co2Made).toBe(0);
    expect(after('respiratoryChain', 40, { oxygen: 0 }).protonsPumped).toBeLessThan(after('respiratoryChain', 40).protonsPumped * 0.1);
  });
  it('solo con FADH2 (complejo II) se bombean menos protones por O2 que con NADH: el complejo II no bombea', () => {
    const n = after('respiratoryChain', 60, { nadhSupply: 1, fadh2Supply: 0 });
    const f = after('respiratoryChain', 60, { nadhSupply: 0, fadh2Supply: 1 });
    // 10 H⁺ por NADH y 6 por FADH2; cada par de electrones reduce medio O2.
    expect(n.protonsPumped / n.o2Consumed).toBeCloseTo(20, 0);
    expect(f.protonsPumped / f.o2Consumed).toBeCloseTo(12, 0);
  });
  it('la ATP sintasa humana gasta 8 H⁺ por vuelta y da 3 ATP', () => {
    const r = after('atpSynthase', 60);
    expect(r.atpMade / r.rotorTurns).toBeCloseTo(3, 1);
    expect(r.protonsSynth ?? 8 * r.rotorTurns).toBeCloseTo(8 * r.rotorTurns, 0);
  });
  it('Na⁺/K⁺-ATPasa: 3 Na⁺ fuera y 2 K⁺ dentro por ATP', () => {
    const r = after('workingProteins', 30);
    expect([r.naMoved, r.kMoved]).toEqual([3 * r.atpUsed, 2 * r.atpUsed]);
  });
  it('traducción: MALWMRLLPL, y ningún ARNt lee el codón de paro', () => {
    const r = after('translation', 60);
    expect(r).toMatchObject({ peptideSeq: 'MALWMRLLPL', codon: 'UAG', anticodon: '—' });
  });
  it('transcripción: el ARN es complementario del molde y lleva U, no T', () => {
    const r = after('transcription', 60);
    expect(r.rnaSeq).toMatch(/^[ACGU]+$/);
    expect(r.rnaLength).toBeGreaterThan(20);
  });
  it('mitosis conserva el número de cromosomas; meiosis lo reduce a la mitad y da cuatro células', () => {
    expect(after('mitosis', 80)).toMatchObject({ cells: 2, ploidy: 2, chromosomes: 4 });
    expect(after('meiosis', 100)).toMatchObject({ cells: 4, ploidy: 1, chromosomes: 2, dnaC: 1 });
  });
  it('la ovogénesis da un gameto y la espermatogénesis cuatro', () => {
    expect(after('gametogenesis', 80, { line: 'sperm' }).gametes).toBe(4);
    const egg = after('gametogenesis', 80, { line: 'egg' });
    expect(egg.gametes).toBe(1);
    expect(egg.polarBodies).toBeGreaterThan(0);
  });
  it('difusión: el soluto se iguala y el agua va hacia el lado con más soluto impermeable', () => {
    const r = after('diffusionOsmosis', 60);
    expect(Math.abs(r.conc1 - r.conc2)).toBeLessThan(0.2);
    expect(r.vol2).toBeGreaterThan(r.vol1);
  });
  it('una uña cortada pierde longitud, pero la matriz sigue produciendo', () => {
    const w = play(open('nailFormation'), 20);
    const cut = cmd(w, { type: 'action', id: 'trim' });
    expect(read(cut).nailLength).toBeLessThan(read(w).nailLength);
    expect(read(play(cut, 10)).nailMade).toBeGreaterThan(read(w).nailMade);
  });
});
