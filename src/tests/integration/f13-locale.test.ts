/**
 * F13 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF13.json';
import { SIMULATED_ERRORS_F13, F13_SCENARIOS } from '../../practices/practice-f13/error-scenarios';
import { F13_STAGE_ORDER } from '../../practices/practice-f13/workflow.machine';
import { f13StageEvidence } from '../../practices/practice-f13/evidence';
import { evaluateF13 } from '../../practices/practice-f13/rubric';
import { CALC_FIELDS_F13, INSTRUMENTS_F13, MCQ_OPTIONS_F13, QUESTIONS_F13, SETUP_FIELDS_F13, emptyF13Notebook } from '../../practices/practice-f13/notebook';
import { buildObjectsF13 } from '../../practices/practice-f13/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f13/feedback';
import { buildDemoScriptF13 } from '../../app/f13/demo/script';
import { fillNotebookF13, idealRouteF13, worldF13 } from '../helpersF13';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f13-world/world.ts', import.meta.url), 'utf8');

describe('F13 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f13', 'f13fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F13).toHaveLength(40);
    for (const e of SIMULATED_ERRORS_F13) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f13fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f13.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f13.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F13\(w, /.test(l) && !/errF13/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(40);
    for (const c of emitted) expect(has(`f13.ev.${c}`), c).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f13.flag.${f}`), f).toBe(true);
    for (const b of ['MASS_FELL']) expect(has(`f13.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F13_STAGE_ORDER) expect(has(`f13.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f13StageEvidence(worldF13(), emptyF13Notebook()))) expect(has(`f13.stageFlag.${f}`), f).toBe(true);
    expect(F13_SCENARIOS).toHaveLength(12);
    for (const id of F13_SCENARIOS) expect(has(`f13.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF13()) {
      expect(has(`f13.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f13.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F13) expect(has(`f13.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of SETUP_FIELDS_F13) expect(has(`f13.nb.setupF.${k}`), k).toBe(true);
    for (const k of CALC_FIELDS_F13) expect(has(`f13.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F13) expect(has(`f13.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ_OPTIONS_F13) expect(has(`f13.nb.mcqOpt.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF13(113);
    const ev = evaluateF13(out.w, fillNotebookF13(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f13.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f13.item.${i.key.replace('f13.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF13({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f13.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f13.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f13.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
