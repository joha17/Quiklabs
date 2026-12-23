/**
 * Recorridos entre escalas: una sola secuencia que encadena modelos. El resultado de un tramo alimenta al siguiente
 * (la PO2 tisular fija el O2 de la cadena respiratoria; los aminoácidos absorbidos, la carga de los ARNt).
 */
import type { ModelState, Params, ProcessModel } from '../atlas-world/types';
import { clamp, defineModel, num } from './define';
import { o2chain, ventilation, heart, o2Pressures, type O2State } from './circulation';
import { absorption, digestion, enzyme, type DigestState } from './tissue';
import { etc } from './cell';
import { folding, transcription, translation } from './genetics';

interface Leg { model: ProcessModel; dur: number; p: Params }
const any = (m: unknown) => m as ProcessModel;
export const ROUTES: Record<string, Leg[]> = {
  air: [
    { model: any(ventilation), dur: 9, p: { breathRate: 12, effort: 5.5, compliance: 1, airwayResistance: 1 } },
    { model: any(o2chain), dur: 11, p: { mode: 'alveolar' } },
    { model: any(o2chain), dur: 9, p: { mode: 'transport' } },
    { model: any(heart), dur: 9, p: { heartRate: 70, contractility: 1, vesselRadius: 1, bloodVolume: 1, mode: 'circuit' } },
    { model: any(o2chain), dur: 11, p: { mode: 'internal' } },
    { model: any(etc), dur: 13, p: { nadhSupply: 0.7, fadh2Supply: 0.3, protonLeak: 0.05, adp: 0.7, oxygen: 1 } },
    { model: any(etc), dur: 13, p: { mode: 'synthase', nadhSupply: 0.7, fadh2Supply: 0.3, protonLeak: 0.05, adp: 0.7, oxygen: 1 } },
  ],
  food: [
    { model: any(digestion), dur: 20, p: { gastricPH: 2, pancreatic: 1, bileFlow: 1, surfaceArea: 1 } },
    { model: any(enzyme), dur: 10, p: { enzyme: 'trypsin', substrate: 80, ph: 8, temp: 37, inhibitor: 0 } },
    { model: any(absorption), dur: 11, p: { surfaceArea: 1, naGradient: 1 } },
    { model: any(transcription), dur: 14, p: { nucleotides: 1, template: 'lower' } },
    { model: any(translation), dur: 24, p: { trna: 1 } },
    { model: any(folding), dur: 22, p: { chaperone: true, temp: 37 } },
  ],
};

export interface JourneyState extends ModelState { leg: number; x: number; main: ModelState; sub: ModelState; subId: string }

export const journey = defineModel<JourneyState>({
  id: 'journey', unit: 'ev',
  init: (p, b) => {
    const route = ROUTES[String(p.route)] ?? ROUTES.air;
    const main = p.route === 'food' ? digestion.initialize(route[0].p, b.rng) : o2chain.initialize({ ...p, mode: 'full' }, b.rng);
    return { leg: 0, x: 0, main, sub: route[0].model.initialize({ ...route[0].p, ...own(p, route[0]) }, b.rng), subId: route[0].model.id };
  },
  step(s, dt) {
    const legs = ROUTES[String(s.p.route)] ?? ROUTES.air;
    s.bt += dt;
    for (const k of Object.keys(s.p)) if (k in s.main.p && k !== 'mode') s.main.p[k] = s.p[k];
    if (s.p.route !== 'food') o2chain.stepMut(s.main as O2State, dt);
    else if (s.leg === 0) digestion.stepMut(s.main as DigestState, dt * 1.6);
    Object.assign(s.sub.p, own(s.p, legs[s.leg]), link(s));
    if (s.p.route === 'food' && s.leg === 0) s.sub = s.main;
    else legs[s.leg].model.stepMut(s.sub, dt);
    s.x += dt / legs[s.leg].dur;
    if (s.x < 1) return;
    if (s.leg === legs.length - 1) { s.x = 1; s.done = true; s.ev++; return; }
    s.leg++;
    s.x = 0;
    s.stage = s.leg;
    s.ev++;
    s.subId = legs[s.leg].model.id;
    const p = { ...legs[s.leg].p, ...own(s.p, legs[s.leg]), ...link(s) };
    s.sub = legs[s.leg].model.initialize(p, s.rng);
  },
  observe(s): Record<string, number> {
    if (s.p.route === 'food') return { aminoAbs: (s.main as DigestState).abs[1], leg: s.leg + 1, peptideLength: s.subId === 'translation' ? String(s.sub.pep).length : s.leg > 4 ? 10 : 0 };
    const P = o2Pressures(s.main as O2State);
    return { pAO2: P[0], paO2: P[2], ptO2: P[5], o2Use: (s.main as O2State).use, atpMade: s.subId === 'etc' ? Number(s.sub.atp) : 0 };
  },
  validate: (s) => (s.p.route !== 'food' ? o2chain.validate(s.main as O2State) : digestion.validate(s.main as DigestState)),
});

/** Parámetros del recorrido que también entiende el modelo del tramo. */
function own(p: Params, leg: Leg): Params {
  const out: Params = {};
  const known = new Set([...Object.keys(leg.p), ...(leg.model.id === 'o2chain' ? ['breathRate', 'tidalVolume', 'perfusion', 'barrier', 'demand'] : [])]);
  for (const k of Object.keys(p)) if (known.has(k) && k !== 'mode') out[k] = p[k];
  if (leg.model.id === 'ventilation' && typeof p.tidalVolume === 'number') out.effort = p.tidalVolume / 95;
  if (leg.model.id === 'heart' && typeof p.perfusion === 'number') out.heartRate = clamp(70 * p.perfusion, 40, 160);
  return out;
}
function link(s: JourneyState): Params {
  if (s.p.route !== 'food') return { oxygen: clamp(o2Pressures(s.main as O2State)[5] / 24, 0, 1.2) };
  return { trna: clamp((s.main as DigestState).abs[1] / 15, 0.02, 1.2) * num(s.p, 'trna', 1) };
}
