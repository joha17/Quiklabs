/**
 * F30 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF30.json';
import { SIMULATED_ERRORS_F30, F30_SCENARIOS } from '../../practices/practice-f30/error-scenarios';
import { F30_STAGE_ORDER } from '../../practices/practice-f30/workflow.machine';
import { f30StageEvidence } from '../../practices/practice-f30/evidence';
import { evaluateF30 } from '../../practices/practice-f30/rubric';
import { CALC_FIELDS_F30, INSTRUMENTS_F30, MCQ1_OPTIONS_F30, MCQ2_OPTIONS_F30, MCQ3_OPTIONS_F30, QUESTIONS_F30, emptyF30Notebook } from '../../practices/practice-f30/notebook';
import { buildObjectsF30 } from '../../practices/practice-f30/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f30/feedback';
import { buildDemoScriptF30 } from '../../app/f30/demo/script';
import { fillNotebookF30, idealRouteF30, worldF30 } from '../helpersF30';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f30-world/world.ts', import.meta.url), 'utf8');

describe('F30 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f30', 'f30fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F30).toHaveLength(40);
    for (const e of SIMULATED_ERRORS_F30) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f30fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f30.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f30.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F30\(w, /.test(l) && !/errF30/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(30);
    for (const c of emitted) expect(has(`f30.ev.${c}`), c).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f30.flag.${f}`), f).toBe(true);
    for (const b of ['BEAM_EXPOSED']) expect(has(`f30.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F30_STAGE_ORDER) expect(has(`f30.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f30StageEvidence(worldF30(), emptyF30Notebook()))) expect(has(`f30.stageFlag.${f}`), f).toBe(true);
    expect(F30_SCENARIOS).toHaveLength(12);
    for (const id of F30_SCENARIOS) expect(has(`f30.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF30()) {
      expect(has(`f30.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f30.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F30) expect(has(`f30.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of CALC_FIELDS_F30) expect(has(`f30.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F30) expect(has(`f30.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F30) expect(has(`f30.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F30) expect(has(`f30.nb.mcq2Opt.${k}`), k).toBe(true);
    for (const k of MCQ3_OPTIONS_F30) expect(has(`f30.nb.mcq3Opt.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF30(130);
    const ev = evaluateF30(out.w, fillNotebookF30(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f30.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f30.item.${i.key.replace('f30.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF30({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f30.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f30.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f30.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
