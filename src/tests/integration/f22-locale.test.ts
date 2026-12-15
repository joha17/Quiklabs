/**
 * F22 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF22.json';
import { SIMULATED_ERRORS_F22, F22_SCENARIOS } from '../../practices/practice-f22/error-scenarios';
import { F22_STAGE_ORDER } from '../../practices/practice-f22/workflow.machine';
import { f22StageEvidence } from '../../practices/practice-f22/evidence';
import { evaluateF22 } from '../../practices/practice-f22/rubric';
import { CALC_FIELDS_F22, INSTRUMENTS_F22, MCQ1_OPTIONS_F22, MCQ2_OPTIONS_F22, QUESTIONS_F22, SETUP_FIELDS_F22, emptyF22Notebook } from '../../practices/practice-f22/notebook';
import { buildObjectsF22 } from '../../practices/practice-f22/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f22/feedback';
import { buildDemoScriptF22 } from '../../app/f22/demo/script';
import { fillNotebookF22, idealRouteF22, worldF22 } from '../helpersF22';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f22-world/world.ts', import.meta.url), 'utf8');

describe('F22 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f22', 'f22fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F22).toHaveLength(40);
    for (const e of SIMULATED_ERRORS_F22) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f22fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f22.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f22.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F22\(w, /.test(l) && !/errF22/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(40);
    for (const c of emitted) expect(has(`f22.ev.${c}`), c).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f22.flag.${f}`), f).toBe(true);
    for (const b of ['SHORT_TRIP', 'OVERHEAT']) expect(has(`f22.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F22_STAGE_ORDER) expect(has(`f22.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f22StageEvidence(worldF22(), emptyF22Notebook()))) expect(has(`f22.stageFlag.${f}`), f).toBe(true);
    expect(F22_SCENARIOS).toHaveLength(12);
    for (const id of F22_SCENARIOS) expect(has(`f22.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF22()) {
      expect(has(`f22.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f22.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F22) expect(has(`f22.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of SETUP_FIELDS_F22) expect(has(`f22.nb.setupF.${k}`), k).toBe(true);
    for (const k of CALC_FIELDS_F22) expect(has(`f22.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F22) expect(has(`f22.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F22) expect(has(`f22.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F22) expect(has(`f22.nb.mcq2Opt.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF22(122);
    const ev = evaluateF22(out.w, fillNotebookF22(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f22.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f22.item.${i.key.replace('f22.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada término, cable, destino y lugar de la sonda tiene texto', () => {
    for (const l of ['red', 'black', 'blue']) expect(has(`f22.lead.${l}`) && has(`f22.term.${l}`), l).toBe(true);
    for (const to of ['ammeter', 'holder', 'stage', 'srcMinus']) expect(has(`f22.target.${to}`) && has(`f22.term.${to}`), to).toBe(true);
    for (const at of ['rest', 'gap', 'em']) expect(has(`f22.probeAt.${at}`) && has(`f22.term.${at}`), at).toBe(true);
    for (const p of ['p1', 'p2', 'p3', 'p4', 'p6', 'p8', 'rod', 'loop', 'lead', 'clamp', 'plate', 'mount', 'magnets', 'tesla01', 'fsensor01']) expect(has(`f22.term.${p}`), p).toBe(true);
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF22({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f22.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f22.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f22.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
