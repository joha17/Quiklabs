/**
 * Parámetros que el usuario ajusta: rango, paso, valor inicial y unidad (clave de `atlas.unit`). `rel` = relativo a la
 * referencia (1 = referencia). `restart`: el valor solo vale al empezar el proceso de nuevo.
 */
export interface ParamDef {
  kind: 'num' | 'flag' | 'opt';
  def: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: readonly string[];
  restart?: boolean;
}
const n = (def: number, min: number, max: number, step: number, unit = 'rel', restart = false): ParamDef => ({ kind: 'num', def, min, max, step, unit, restart });
const f = (def: boolean, restart = false): ParamDef => ({ kind: 'flag', def, restart });
const o = (def: string, options: readonly string[], restart = false): ParamDef => ({ kind: 'opt', def, options, restart });

export const PARAMS = {
  // Circulación y sangre
  heartRate: n(70, 40, 180, 1, 'bpm'), contractility: n(1, 0.4, 1.8, 0.05), vesselRadius: n(1, 0.7, 1.3, 0.01), bloodVolume: n(1, 0.75, 1.2, 0.01, 'rel', true),
  timeScale: n(0.4, 0.05, 1, 0.05, 'times'), hematocrit: n(45, 15, 65, 1, 'pct'), platelets: n(1, 0.05, 1.5, 0.05), clotFactors: n(1, 0.05, 1.5, 0.05), lesion: n(0.6, 0.1, 1, 0.05),
  // Respiración
  breathRate: n(12, 4, 40, 1, 'rpm'), tidalVolume: n(500, 160, 1500, 10, 'mL'), perfusion: n(1, 0.2, 2, 0.05), barrier: n(1, 0.5, 5, 0.1), demand: n(1, 0.5, 4, 0.1),
  effort: n(5.5, 1, 18, 0.5, 'cmH2O'), compliance: n(1, 0.3, 1.6, 0.05), airwayResistance: n(1, 0.5, 8, 0.25),
  intensity: n(0.6, 0, 1, 0.05), o2Delivery: n(1, 0.3, 1.3, 0.05), fuel: n(1, 0.1, 1, 0.05),
  // Nervioso y sentidos
  myelin: n(1, 0, 1, 0.05), stimulus: n(20, 0, 40, 0.5, 'uAcm2'), stimFreq: n(1, 0.5, 3, 0.1), release: n(0.6, 0, 1, 0.05), clearance: n(1, 0.1, 2, 0.05), synType: o('exc', ['exc', 'inh']),
  nerveVelocity: n(70, 15, 100, 1, 'ms1'), tap: n(0.7, 0, 1, 0.05), sympathetic: n(0.7, 0, 1, 0.05), parasympathetic: n(0.3, 0, 1, 0.05),
  objectDistance: n(1, 0.1, 6, 0.05, 'm'), accommodation: n(8, 0, 12, 0.5, 'D'), autoFocus: f(true), lensPower: n(0, 0, 12, 0.25, 'D'), light: n(2, -3, 5, 0.1, 'loglux'),
  toneLog: n(3, 1.3, 4.3, 0.01, 'loghz'), loudness: n(60, 0, 100, 1, 'dB'), spin: n(90, 0, 180, 5, 'degs'), linearAccel: n(0, -3, 3, 0.1, 'ms2'), tilt: n(0, -60, 60, 1, 'deg'), cupulaTau: n(5, 2, 10, 0.5, 's'),
  tasteType: o('sweet', ['sweet', 'salty', 'sour', 'bitter', 'umami']), tasteConc: n(0.5, 0, 1, 0.02), odorA: n(0.5, 0, 1, 0.02), odorB: n(0, 0, 1, 0.02),
  pressure: n(0.5, 0, 1, 0.02), temperature: n(32, 10, 50, 0.5, 'C'), region: o('finger', ['finger', 'palm', 'forearm', 'back']), separation: n(8, 1, 60, 1, 'mm'),
  // Endocrino y homeostasis
  ambient: n(24, 0, 45, 0.5, 'C'), activity: n(0, 0, 1, 0.05), hormoneClass: o('peptide', ['peptide', 'steroid'], true), secretion: n(0.7, 0, 1, 0.05), receptorSens: n(1, 0.05, 1, 0.05),
  meal: n(60, 10, 120, 5, 'g'), betaCell: n(1, 0, 1.3, 0.05), insulinSens: n(1, 0.1, 1.5, 0.05), stressor: n(0.6, 0, 1, 0.05), coldDrive: n(1, 0.5, 2, 0.05), glandFunction: n(1, 0.1, 1.8, 0.05), feedback: f(true),
  calciumIntake: n(1, 0, 2, 0.05), pthGland: n(1, 0, 2, 0.05), adhResponse: n(1, 0, 1, 0.05), sweatRate: n(0.02, 0, 1, 0.01, 'Lh'), waterIntake: n(0.11, 0, 1, 0.01, 'Lh'), saltIntake: n(1, 0, 3, 0.05),
  // Piel, hueso y músculo
  renewal: n(1, 0.3, 3, 0.05), uv: n(0.2, 0, 1, 0.05), woundDepth: o('deep', ['superficial', 'deep'], true), tissuePerfusion: n(1, 0.1, 1.3, 0.05), nutrients: n(1, 0.1, 1.2, 0.05),
  anagenYears: n(3, 0.5, 6, 0.25, 'yr'), hairGrowth: n(1, 0.3, 1.5, 0.05, 'cmmo'), nailGrowth: n(1, 0.3, 1.6, 0.05),
  jointType: o('hinge', ['hinge', 'ball', 'pivot', 'saddle', 'condyloid', 'plane'], true), jointSpeed: n(1, 0.3, 2.5, 0.1), jointRange: n(0.8, 0.1, 1, 0.05),
  formation: n(1, 0.3, 1.25, 0.05), resorption: n(1, 0.3, 1.2, 0.05), stability: n(0.9, 0, 1, 0.05),
  stimHz: n(12, 0, 60, 1, 'Hz'), load: n(0.3, 0, 1.2, 0.05), atpSupply: n(1, 0, 1, 0.05), caRelease: n(1, 0, 1, 0.05),
  // Linfa y defensa
  capillaryP: n(17, 12, 32, 0.5, 'mmHg'), lymphFunction: n(1, 0, 1.3, 0.05), movement: n(0.6, 0, 1, 0.05), innate: n(1, 0.1, 1.3, 0.05), adaptive: n(1, 0, 1.3, 0.05),
  injury: n(0.7, 0.2, 1, 0.05, 'rel', true), leukocytes: n(1, 0.1, 1.3, 0.05), opsonins: n(0.6, 0, 1, 0.05), lysosomes: n(1, 0, 1, 0.05),
  // Digestión
  gastricPH: n(2, 1, 7, 0.1, 'pH'), pancreatic: n(1, 0, 1.2, 0.05), bileFlow: n(1, 0, 1.2, 0.05), surfaceArea: n(1, 0.1, 1.2, 0.05), naGradient: n(1, 0, 1.2, 0.05),
  enzyme: o('amylase', ['amylase', 'pepsin', 'trypsin', 'peptidase', 'lipase', 'lactase', 'sucrase', 'carbonic'], true), substrate: n(60, 5, 200, 5, 'uM', true), ph: n(7, 1, 12, 0.1, 'pH'), temp: n(37, 5, 70, 1, 'C'), inhibitor: n(0, 0, 1, 0.05),
  portalGlucose: n(0.7, 0, 1, 0.05), aminoLoad: n(0.5, 0, 1, 0.05), chymeAcid: n(0.6, 0, 1, 0.05), chymeFat: n(0.5, 0, 1, 0.05), bloodGlucose: n(110, 50, 300, 5, 'mgdL'),
  // Riñón y vejiga
  glomerularP: n(55, 40, 70, 1, 'mmHg'), adhLevel: n(0.6, 0, 1, 0.05), aldosteroneLevel: n(0.5, 0, 1, 0.05), plasmaGlucose: n(90, 60, 600, 10, 'mgdL'), secretionRate: n(1, 0, 2, 0.05),
  ureterFlow: n(1.5, 0.5, 10, 0.5, 'mLmin'), capacity: n(450, 250, 600, 10, 'mL'), voluntary: o('auto', ['auto', 'hold', 'void']),
  // Célula
  soluteLeft: n(10, 1, 50, 1, 'mM', true), impermeant: n(100, 0, 300, 10, 'mM', true), diffusivity: n(1, 0.1, 5, 0.1, 'e5cm2s'), area: n(10, 1, 40, 1, 'cm2'), thickness: n(10, 2, 50, 1, 'um'), waterPerm: n(1, 0, 2, 0.05),
  channelOpen: n(0.4, 0, 1, 0.05), glut: n(0.6, 0, 1, 0.05), glucoseOut: n(5, 0, 25, 0.5, 'mM'), glucoseN: n(2, 1, 6, 1, 'molec', true), energyCharge: n(0.4, 0.1, 1, 0.05), nadRegen: f(true),
  oxygen: n(1, 0, 1.2, 0.05), acetylN: n(2, 1, 8, 1, 'molec', true), nadhSupply: n(0.7, 0, 1, 0.05), fadh2Supply: n(0.3, 0, 1, 0.05), adp: n(0.7, 0, 1, 0.05), protonLeak: n(0.05, 0, 1, 0.01),
  protein: o('nak', ['nak', 'channel', 'receptor', 'hemoglobin', 'myosin', 'kinesin', 'dynein', 'aquaporin', 'glut', 'enzymeP'], true), ligand: n(0.8, 0, 1, 0.05),
  // Genética y reproducción
  crossover: f(true), nondisjunction: f(false, true), line: o('sperm', ['sperm', 'egg'], true), lhLevel: n(0.7, 0, 1, 0.05), fshLevel: n(0.7, 0, 1, 0.05), cycleLength: n(28, 24, 35, 1, 'd'), motility: n(1, 0.1, 1.5, 0.05),
  nucleotides: n(1, 0, 1, 0.05), helicase: n(1, 0.1, 1.5, 0.05), ligase: f(true), template: o('lower', ['lower', 'upper'], true), exonSkip: f(false), trna: n(1, 0, 1, 0.05), chaperone: f(true),
  dwell: n(6, 2, 15, 1, 's'), sex: o('f', ['f', 'm'], true),
} satisfies Record<string, ParamDef>;
export type ParamId = keyof typeof PARAMS;
export const paramDef = (id: string): ParamDef | undefined => (PARAMS as Record<string, ParamDef>)[id];

export function checkParam(id: string, value: unknown): 'UNKNOWN_PARAM' | 'OUT_OF_RANGE' | null {
  const d = paramDef(id);
  if (!d) return 'UNKNOWN_PARAM';
  if (d.kind === 'num') return typeof value === 'number' && Number.isFinite(value) && value >= d.min! - 1e-9 && value <= d.max! + 1e-9 ? null : 'OUT_OF_RANGE';
  if (d.kind === 'flag') return typeof value === 'boolean' ? null : 'OUT_OF_RANGE';
  return typeof value === 'string' && d.options!.includes(value) ? null : 'OUT_OF_RANGE';
}

/** Observables: unidad (clave de `atlas.unit`), decimales y si tiene sentido en gráfica. */
export const OBS: Record<string, { unit: string; d: number; text?: boolean }> = {
  heartRateObs: { unit: 'bpm', d: 0 }, strokeVolume: { unit: 'mL', d: 0 }, cardiacOutput: { unit: 'Lmin', d: 2 }, lvVolume: { unit: 'mL', d: 0 }, lvPressure: { unit: 'mmHg', d: 0 }, aorticPressure: { unit: 'mmHg', d: 0 }, systolic: { unit: 'mmHg', d: 0 }, diastolic: { unit: 'mmHg', d: 0 }, systemicFlow: { unit: 'Lmin', d: 1 }, ejection: { unit: 'pct', d: 0 },
  hematocritObs: { unit: 'pct', d: 0 }, viscosity: { unit: 'relPlasma', d: 2 }, resistanceRel: { unit: 'rel', d: 2 }, flowRel: { unit: 'rel', d: 2 }, epo: { unit: 'rel', d: 2 }, reticulocytes: { unit: 'rel', d: 2 },
  bleeding: { unit: 'rel', d: 2 }, plugIndex: { unit: 'idx', d: 2 }, thrombinIndex: { unit: 'idx', d: 2 }, fibrinIndex: { unit: 'idx', d: 2 }, vasoconstriction: { unit: 'idx', d: 2 },
  minuteVent: { unit: 'Lmin', d: 1 }, alveolarVent: { unit: 'Lmin', d: 1 }, pAO2: { unit: 'mmHg', d: 0 }, paO2: { unit: 'mmHg', d: 0 }, pvO2: { unit: 'mmHg', d: 0 }, ptO2: { unit: 'mmHg', d: 0 }, pvCO2: { unit: 'mmHg', d: 0 }, paCO2: { unit: 'mmHg', d: 0 },
  satArterial: { unit: 'pct', d: 1 }, satVenous: { unit: 'pct', d: 1 }, o2ContentA: { unit: 'mLdL', d: 1 }, o2Dissolved: { unit: 'mLdL', d: 2 }, o2Transfer: { unit: 'mLmin', d: 0 }, o2Use: { unit: 'mLmin', d: 0 }, atpSupply: { unit: 'relDemand', d: 2 },
  lungVolume: { unit: 'mL', d: 0 }, tidalVolumeObs: { unit: 'mL', d: 0 }, alveolarPressure: { unit: 'cmH2O', d: 1 }, pleuralPressure: { unit: 'cmH2O', d: 1 }, airFlow: { unit: 'Ls', d: 2 },
  o2Uptake: { unit: 'Lmin', d: 2 }, forceRel: { unit: 'rel', d: 2 }, lactate: { unit: 'relRest', d: 1 }, coreTemp: { unit: 'C', d: 2 }, sweatLoss: { unit: 'L', d: 2 },
  membraneV: { unit: 'mV', d: 0 }, gNa: { unit: 'mScm2', d: 1 }, gK: { unit: 'mScm2', d: 1 }, naInactivation: { unit: 'pct', d: 0 }, latency: { unit: 'ms', d: 2 }, conductionRel: { unit: 'relMyelin', d: 2 }, spikes: { unit: 'count', d: 0 },
  terminalCa: { unit: 'rel', d: 2 }, transmitter: { unit: 'rel', d: 2 }, receptorsOpen: { unit: 'pct', d: 0 }, quanta: { unit: 'count', d: 0 }, reflexLatency: { unit: 'ms', d: 1 }, kneeAngle: { unit: 'deg', d: 0 }, response: { unit: 'pct', d: 0 },
  pupilMm: { unit: 'mm', d: 1 }, airwayRadius: { unit: 'rel', d: 2 }, motility: { unit: 'rel', d: 2 }, sweatRel: { unit: 'rel', d: 2 }, lensPowerObs: { unit: 'D', d: 1 }, imageDistance: { unit: 'mm', d: 2 }, defocus: { unit: 'D', d: 2 }, blur: { unit: 'um', d: 0 }, rodResponse: { unit: 'pct', d: 0 }, coneResponse: { unit: 'pct', d: 0 },
  toneHz: { unit: 'Hz', d: 0 }, cochlearPlace: { unit: 'mmBase', d: 1 }, bundle: { unit: 'rel', d: 2 }, metOpen: { unit: 'pct', d: 0 }, firingRate: { unit: 'relHz', d: 0 }, angularVelocity: { unit: 'degs', d: 0 }, cupula: { unit: 'rel', d: 2 }, canalFiring: { unit: 'relHz', d: 0 }, otolith: { unit: 'rel', d: 2 }, otolithFiring: { unit: 'relHz', d: 0 },
  receptorAct: { unit: 'pct', d: 0 }, adaptation: { unit: 'pct', d: 0 }, signalRel: { unit: 'pct', d: 0 }, odorR1: { unit: 'pct', d: 0 }, odorR2: { unit: 'pct', d: 0 }, odorR3: { unit: 'pct', d: 0 }, odorR4: { unit: 'pct', d: 0 },
  merkel: { unit: 'pct', d: 0 }, meissner: { unit: 'pct', d: 0 }, pacini: { unit: 'pct', d: 0 }, ruffini: { unit: 'pct', d: 0 }, cold: { unit: 'pct', d: 0 }, warm: { unit: 'pct', d: 0 }, twoPoint: { unit: '', d: 0, text: true }, threshold: { unit: 'mm', d: 0 },
  skinTemp: { unit: 'C', d: 1 }, skinFlow: { unit: 'pct', d: 0 }, shivering: { unit: 'rel', d: 2 }, heatMade: { unit: 'W', d: 0 }, heatLost: { unit: 'W', d: 0 },
  hormoneRel: { unit: 'rel', d: 2 }, receptorsBound: { unit: 'pct', d: 0 }, secondMessenger: { unit: 'rel', d: 2 }, mrnaRel: { unit: 'rel', d: 2 }, targetResponse: { unit: 'pct', d: 0 }, glycemia: { unit: 'mgdL', d: 0 }, insulin: { unit: 'uUmL', d: 0 }, glucagonRel: { unit: 'rel', d: 2 }, glycogen: { unit: 'g', d: 0 }, gutGlucose: { unit: 'g', d: 0 },
  crh: { unit: 'rel', d: 2 }, acth: { unit: 'rel', d: 2 }, cortisol: { unit: 'rel', d: 2 }, adrenaline: { unit: 'rel', d: 2 }, trh: { unit: 'rel', d: 2 }, tsh: { unit: 'rel', d: 2 }, t4: { unit: 'rel', d: 2 }, metabolicRate: { unit: 'pctRef', d: 0 },
  calcemia: { unit: 'mgdL', d: 1 }, pth: { unit: 'rel', d: 2 }, calcitriol: { unit: 'rel', d: 2 }, calcitonin: { unit: 'rel', d: 2 }, boneFlux: { unit: 'idx', d: 2 }, gutFlux: { unit: 'idx', d: 2 }, kidneyFlux: { unit: 'idx', d: 2 },
  osmolality: { unit: 'mOsm', d: 0 }, bodyWater: { unit: 'L', d: 2 }, adh: { unit: 'idx', d: 2 }, aldosterone: { unit: 'idx', d: 2 }, urineFlow: { unit: 'mLmin', d: 2 }, thirst: { unit: 'pct', d: 0 },
  stop: { unit: 'count', d: 0 }, mitoses: { unit: 'count', d: 0 }, melaninRel: { unit: 'rel', d: 2 }, transit: { unit: 'd', d: 0 }, woundArea: { unit: 'pct', d: 0 }, epithelium: { unit: 'pct', d: 0 }, matrixIndex: { unit: 'pct', d: 0 }, vesselIndex: { unit: 'pct', d: 0 }, inflammation: { unit: 'pct', d: 0 }, collagenMaturity: { unit: 'pct', d: 0 },
  hairLength: { unit: 'cm', d: 1 }, matrixActivity: { unit: 'pct', d: 0 }, hairCount: { unit: 'count', d: 0 }, nailLength: { unit: 'mm', d: 1 }, markPosition: { unit: 'mm', d: 1 }, nailMade: { unit: 'mm', d: 1 }, jointAngle: { unit: 'deg', d: 0 }, jointVelocity: { unit: 'degs', d: 0 },
  boneMass: { unit: 'pctRef', d: 1 }, resorbed: { unit: 'pct', d: 0 }, formed: { unit: 'pct', d: 0 }, mineralized: { unit: 'pct', d: 0 }, bmuCycles: { unit: 'count', d: 0 }, callus: { unit: 'pct', d: 0 }, mineralIndex: { unit: 'pct', d: 0 }, strengthIndex: { unit: 'pct', d: 0 }, fragmentMotion: { unit: 'pct', d: 0 },
  sarcomereLength: { unit: 'um', d: 2 }, calciumRel: { unit: 'rel', d: 2 }, atpLevel: { unit: 'rel', d: 2 }, phosphocreatine: { unit: 'rel', d: 2 }, phosphate: { unit: 'rel', d: 2 }, bridgeCycles: { unit: 'count', d: 0 }, overlapObs: { unit: 'pct', d: 0 },
  interstitial: { unit: 'pctRef', d: 0 }, filtration: { unit: 'Ld', d: 1 }, lymphFlow: { unit: 'Ld', d: 1 }, edemaIndex: { unit: 'pct', d: 0 }, antigen: { unit: 'rel', d: 2 }, innateCells: { unit: 'pct', d: 0 }, effectorCells: { unit: 'pct', d: 0 }, antibodies: { unit: 'rel', d: 2 }, memoryCells: { unit: 'pct', d: 0 }, exposures: { unit: 'count', d: 0 },
  mediators: { unit: 'pct', d: 0 }, permeability: { unit: 'pct', d: 0 }, neutrophils: { unit: 'pct', d: 0 }, macrophages: { unit: 'pct', d: 0 }, debris: { unit: 'pct', d: 0 }, particleIntact: { unit: 'pct', d: 0 }, eaten: { unit: 'count', d: 0 },
  starchLeft: { unit: 'g', d: 1 }, proteinLeft: { unit: 'g', d: 1 }, fatLeft: { unit: 'g', d: 1 }, sugarAbs: { unit: 'g', d: 1 }, aminoAbs: { unit: 'g', d: 1 }, lipidAbs: { unit: 'g', d: 1 }, absorbedPct: { unit: 'pct', d: 0 }, lumenLeft: { unit: 'pct', d: 0 }, glucoseBlood: { unit: 'relUnits', d: 0 }, aminoBlood: { unit: 'relUnits', d: 0 }, lipidLymph: { unit: 'relUnits', d: 0 }, absorptionRate: { unit: 'relUnitsMin', d: 1 },
  substrateLeft: { unit: 'uM', d: 0 }, productMade: { unit: 'uM', d: 0 }, rate: { unit: 'relRate', d: 2 }, turnovers: { unit: 'count', d: 0 }, ammonia: { unit: 'rel', d: 2 }, ureaMade: { unit: 'relUnits', d: 1 }, bileMade: { unit: 'mL', d: 0 },
  duodenalPH: { unit: 'pH', d: 1 }, secretin: { unit: 'pct', d: 0 }, cck: { unit: 'pct', d: 0 }, bicarbonate: { unit: 'pct', d: 0 }, zymogens: { unit: 'pct', d: 0 }, insulinRel: { unit: 'pct', d: 0 }, glucagonRelP: { unit: 'pct', d: 0 },
  gfr: { unit: 'mLmin', d: 0 }, netFiltration: { unit: 'mmHg', d: 0 }, urineOsm: { unit: 'mOsm', d: 0 }, glucoseFiltered: { unit: 'mgmin', d: 0 }, glucoseReab: { unit: 'mgmin', d: 0 }, glucoseExcreted: { unit: 'mgmin', d: 0 }, sodiumExcreted: { unit: 'umolmin', d: 0 }, acidFiltered: { unit: 'umolmin', d: 1 }, acidSecreted: { unit: 'umolmin', d: 1 }, acidExcreted: { unit: 'umolmin', d: 1 },
  bladderVolume: { unit: 'mL', d: 0 }, stretchSignal: { unit: 'pct', d: 0 }, detrusor: { unit: 'pct', d: 0 }, outletTone: { unit: 'pct', d: 0 }, externalTone: { unit: 'pct', d: 0 }, voidFlow: { unit: 'mLs', d: 1 }, continence: { unit: '', d: 0, text: true },
  conc1: { unit: 'mM', d: 2 }, conc2: { unit: 'mM', d: 2 }, fluxJ: { unit: 'nmols', d: 1 }, waterFlux: { unit: 'relUnits', d: 1 }, vol1: { unit: 'rel', d: 2 }, vol2: { unit: 'rel', d: 2 }, naInside: { unit: 'mM', d: 0 }, kInside: { unit: 'mM', d: 0 }, glucoseInside: { unit: 'mM', d: 1 }, atpUsed: { unit: 'molec', d: 0 },
  glucoseLeft: { unit: 'molec', d: 0 }, pyruvate: { unit: 'molec', d: 0 }, atpNet: { unit: 'molec', d: 0 }, atpInvested: { unit: 'molec', d: 0 }, atpGained: { unit: 'molec', d: 0 }, nadh: { unit: 'molec', d: 0 }, acetylCoA: { unit: 'molec', d: 0 }, lactateMade: { unit: 'molec', d: 0 }, co2Made: { unit: 'molec', d: 0 }, nadFree: { unit: 'molec', d: 0 }, nadhMade: { unit: 'molec', d: 0 }, fadh2Made: { unit: 'molec', d: 0 }, gtpMade: { unit: 'molec', d: 0 }, turns: { unit: 'count', d: 0 },
  protonMotive: { unit: 'mV', d: 0 }, protonsPumped: { unit: 'molec', d: 0 }, protonsSynth: { unit: 'molec', d: 0 }, protonsLeak: { unit: 'molec', d: 0 }, o2Consumed: { unit: 'molec', d: 1 }, atpMade: { unit: 'molec', d: 0 }, rotorTurns: { unit: 'turns', d: 2 }, protonFlow: { unit: 'perS', d: 1 }, cycles: { unit: 'count', d: 0 }, naMoved: { unit: 'molec', d: 0 }, kMoved: { unit: 'molec', d: 0 }, distanceNm: { unit: 'nm', d: 0 },
  cells: { unit: 'count', d: 0 }, chromosomes: { unit: 'count', d: 0 }, chromatids: { unit: 'count', d: 0 }, ploidy: { unit: 'n', d: 0 }, dnaC: { unit: 'c', d: 0 }, homologs: { unit: 'count', d: 0 }, gametes: { unit: 'count', d: 0 }, polarBodies: { unit: 'count', d: 0 },
  cycleDay: { unit: 'day', d: 0 }, fsh: { unit: 'relMax', d: 2 }, lh: { unit: 'relMax', d: 2 }, estradiol: { unit: 'relMax', d: 2 }, progesterone: { unit: 'relMax', d: 2 }, follicle: { unit: 'mm', d: 0 }, endometrium: { unit: 'mm', d: 1 },
  forkPos: { unit: 'nt', d: 0 }, leadingNt: { unit: 'nt', d: 0 }, laggingNt: { unit: 'nt', d: 0 }, okazaki: { unit: 'count', d: 0 }, nicks: { unit: 'count', d: 0 }, rnaLength: { unit: 'nt', d: 0 }, rnaSeq: { unit: '', d: 0, text: true }, transcriptNt: { unit: 'nt', d: 0 }, exonsKept: { unit: 'count', d: 0 }, intronsLeft: { unit: 'count', d: 0 },
  codon: { unit: '', d: 0, text: true }, anticodon: { unit: '', d: 0, text: true }, peptideLength: { unit: 'aa', d: 0 }, peptideSeq: { unit: '', d: 0, text: true }, bonds: { unit: 'count', d: 0 }, waterReleased: { unit: 'molec', d: 0 }, foldedPct: { unit: 'pct', d: 0 }, misfoldedPct: { unit: 'pct', d: 0 }, leg: { unit: 'count', d: 0 },
};
