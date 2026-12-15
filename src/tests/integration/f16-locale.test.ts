/**
 * F16 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF16.json';
import { SIMULATED_ERRORS_F16, F16_SCENARIOS } from '../../practices/practice-f16/error-scenarios';
import { F16_STAGE_ORDER } from '../../practices/practice-f16/workflow.machine';
import { f16StageEvidence } from '../../practices/practice-f16/evidence';
import { evaluateF16 } from '../../practices/practice-f16/rubric';
import { CALC_FIELDS_F16, INSTRUMENTS_F16, MCQ1_OPTIONS_F16, MCQ2_OPTIONS_F16, MCQ3_OPTIONS_F16, QUESTIONS_F16, SETUP_FIELDS_F16, emptyF16Notebook } from '../../practices/practice-f16/notebook';
import { buildObjectsF16 } from '../../practices/practice-f16/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f16/feedback';
import { buildDemoScriptF16 } from '../../app/f16/demo/script';
import { fillNotebookF16, idealRouteF16, worldF16 } from '../helpersF16';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f16-world/world.ts', import.meta.url), 'utf8');

describe('F16 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f16', 'f16fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F16).toHaveLength(40);
    for (const e of SIMULATED_ERRORS_F16) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f16fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f16.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f16.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F16\(w, /.test(l) && !/errF16/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(40);
    for (const c of emitted) expect(has(`f16.ev.${c}`), c).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f16.flag.${f}`), f).toBe(true);
    for (const b of ['BURN']) expect(has(`f16.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F16_STAGE_ORDER) expect(has(`f16.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f16StageEvidence(worldF16(), emptyF16Notebook()))) expect(has(`f16.stageFlag.${f}`), f).toBe(true);
    expect(F16_SCENARIOS).toHaveLength(12);
    for (const id of F16_SCENARIOS) expect(has(`f16.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF16()) {
      expect(has(`f16.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f16.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F16) expect(has(`f16.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of SETUP_FIELDS_F16) expect(has(`f16.nb.setupF.${k}`), k).toBe(true);
    for (const k of CALC_FIELDS_F16) expect(has(`f16.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F16) expect(has(`f16.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F16) expect(has(`f16.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F16) expect(has(`f16.nb.mcq2Opt.${k}`), k).toBe(true);
    for (const k of MCQ3_OPTIONS_F16) expect(has(`f16.nb.mcq3Opt.${k}`), k).toBe(true);
    for (const k of ['mcq1', 'mcq2', 'mcq3']) expect(has(`f16.nb.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF16(116);
    const ev = evaluateF16(out.w, fillNotebookF16(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f16.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f16.item.${i.key.replace('f16.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF16({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f16.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f16.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f16.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
