/**
 * F26 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF26.json';
import { SIMULATED_ERRORS_F26, F26_SCENARIOS } from '../../practices/practice-f26/error-scenarios';
import { F26_STAGE_ORDER } from '../../practices/practice-f26/workflow.machine';
import { f26StageEvidence } from '../../practices/practice-f26/evidence';
import { evaluateF26 } from '../../practices/practice-f26/rubric';
import { CALC_FIELDS_F26, INSTRUMENTS_F26, MCQ1_OPTIONS_F26, MCQ2_OPTIONS_F26, MCQ3_OPTIONS_F26, QUESTIONS_F26, CONDITIONS_F26, SETUP_FIELDS_F26, emptyF26Notebook } from '../../practices/practice-f26/notebook';
import { buildObjectsF26 } from '../../practices/practice-f26/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f26/feedback';
import { buildDemoScriptF26 } from '../../app/f26/demo/script';
import { fillNotebookF26, idealRouteF26, worldF26 } from '../helpersF26';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f26-world/world.ts', import.meta.url), 'utf8');

describe('F26 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f26', 'f26fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F26).toHaveLength(45);
    for (const e of SIMULATED_ERRORS_F26) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f26fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f26.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f26.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F26\(w, /.test(l) && !/errF26/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(30);
    for (const c of emitted) expect(has(`f26.ev.${c}`), c).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f26.flag.${f}`), f).toBe(true);
    for (const b of ['GROUND_LOOP', 'CAP_DAMAGED']) expect(has(`f26.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F26_STAGE_ORDER) expect(has(`f26.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f26StageEvidence(worldF26(), emptyF26Notebook()))) expect(has(`f26.stageFlag.${f}`), f).toBe(true);
    expect(F26_SCENARIOS).toHaveLength(12);
    for (const id of F26_SCENARIOS) expect(has(`f26.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF26()) {
      expect(has(`f26.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f26.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F26) expect(has(`f26.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of SETUP_FIELDS_F26) expect(has(`f26.nb.setupF.${k}`), k).toBe(true);
    for (const k of CALC_FIELDS_F26) expect(has(`f26.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F26) expect(has(`f26.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F26) expect(has(`f26.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F26) expect(has(`f26.nb.mcq2Opt.${k}`), k).toBe(true);
    for (const k of MCQ3_OPTIONS_F26) expect(has(`f26.nb.mcq3Opt.${k}`), k).toBe(true);
    for (const k of CONDITIONS_F26) expect(has(`f26.nb.condOpt.${k}`), k).toBe(true);
    for (const k of ['ppe', 'damage']) expect(has(`f26fb.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF26(118);
    const ev = evaluateF26(out.w, fillNotebookF26(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f26.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f26.item.${i.key.replace('f26.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF26({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f26.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f26.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f26.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
