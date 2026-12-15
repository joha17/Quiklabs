/**
 * F18 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF18.json';
import { SIMULATED_ERRORS_F18, F18_SCENARIOS } from '../../practices/practice-f18/error-scenarios';
import { F18_STAGE_ORDER } from '../../practices/practice-f18/workflow.machine';
import { f18StageEvidence } from '../../practices/practice-f18/evidence';
import { evaluateF18 } from '../../practices/practice-f18/rubric';
import { CALC_FIELDS_F18, INSTRUMENTS_F18, MCQ1_OPTIONS_F18, MCQ2_OPTIONS_F18, MCQ3_OPTIONS_F18, QUESTIONS_F18, CONDITIONS_F18, SETUP_FIELDS_F18, emptyF18Notebook } from '../../practices/practice-f18/notebook';
import { buildObjectsF18 } from '../../practices/practice-f18/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f18/feedback';
import { buildDemoScriptF18 } from '../../app/f18/demo/script';
import { fillNotebookF18, idealRouteF18, worldF18 } from '../helpersF18';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f18-world/world.ts', import.meta.url), 'utf8');

describe('F18 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f18', 'f18fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F18).toHaveLength(45);
    for (const e of SIMULATED_ERRORS_F18) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f18fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f18.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f18.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F18\(w, /.test(l) && !/errF18/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(30);
    for (const c of emitted) expect(has(`f18.ev.${c}`), c).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f18.flag.${f}`), f).toBe(true);
    for (const b of ['GROUND_LOOP', 'CAP_DAMAGED']) expect(has(`f18.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F18_STAGE_ORDER) expect(has(`f18.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f18StageEvidence(worldF18(), emptyF18Notebook()))) expect(has(`f18.stageFlag.${f}`), f).toBe(true);
    expect(F18_SCENARIOS).toHaveLength(12);
    for (const id of F18_SCENARIOS) expect(has(`f18.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF18()) {
      expect(has(`f18.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f18.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F18) expect(has(`f18.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of SETUP_FIELDS_F18) expect(has(`f18.nb.setupF.${k}`), k).toBe(true);
    for (const k of CALC_FIELDS_F18) expect(has(`f18.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F18) expect(has(`f18.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F18) expect(has(`f18.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F18) expect(has(`f18.nb.mcq2Opt.${k}`), k).toBe(true);
    for (const k of MCQ3_OPTIONS_F18) expect(has(`f18.nb.mcq3Opt.${k}`), k).toBe(true);
    for (const k of CONDITIONS_F18) expect(has(`f18.nb.condOpt.${k}`), k).toBe(true);
    for (const k of ['ppe', 'damage']) expect(has(`f18fb.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF18(118);
    const ev = evaluateF18(out.w, fillNotebookF18(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f18.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f18.item.${i.key.replace('f18.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF18({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f18.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f18.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f18.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
