/**
 * F20 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF20.json';
import { SIMULATED_ERRORS_F20, F20_SCENARIOS } from '../../practices/practice-f20/error-scenarios';
import { F20_STAGE_ORDER } from '../../practices/practice-f20/workflow.machine';
import { f20StageEvidence } from '../../practices/practice-f20/evidence';
import { evaluateF20 } from '../../practices/practice-f20/rubric';
import { CALC_FIELDS_F20, INSTRUMENTS_F20, MCQ1_OPTIONS_F20, MCQ2_OPTIONS_F20, QUESTIONS_F20, RAILS_F20, emptyF20Notebook } from '../../practices/practice-f20/notebook';
import { buildObjectsF20 } from '../../practices/practice-f20/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f20/feedback';
import { buildDemoScriptF20 } from '../../app/f20/demo/script';
import { fillNotebookF20, idealRouteF20, worldF20 } from '../helpersF20';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f20-world/world.ts', import.meta.url), 'utf8');

describe('F20 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f20', 'f20fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F20).toHaveLength(46);
    for (const e of SIMULATED_ERRORS_F20) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f20fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f20.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f20.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F20\(w, /.test(l) && !/errF20/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(40);
    for (const c of emitted) expect(has(`f20.ev.${c}`), c).toBe(true);
    const pushed = [...src.matchAll(/(?:qf|flags|out|f)\.push\(((?:'[A-Z_]+',? ?)+)\)/g)].flatMap((m) => [...m[1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]));
    const spread = [...src.matchAll(/\[\.\.\.flags, ((?:'[A-Z_]+',? ?)+)\]/g)].flatMap((m) => [...m[1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]));
    const flags = new Set([...pushed, ...spread]);
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f20.flag.${f}`), f).toBe(true);
    for (const b of ['SUPPLY_SHORT', 'PART_BURNT']) expect(has(`f20.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F20_STAGE_ORDER) expect(has(`f20.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f20StageEvidence(worldF20(), emptyF20Notebook()))) expect(has(`f20.stageFlag.${f}`), f).toBe(true);
    expect(F20_SCENARIOS).toHaveLength(12);
    for (const id of F20_SCENARIOS) expect(has(`f20.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF20()) {
      expect(has(`f20.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f20.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F20) expect(has(`f20.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of CALC_FIELDS_F20) expect(has(`f20.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F20) expect(has(`f20.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F20) expect(has(`f20.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F20) expect(has(`f20.nb.mcq2Opt.${k}`), k).toBe(true);
    for (const k of RAILS_F20) expect(has(`f20.nb.railsOpt.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF20(120);
    const ev = evaluateF20(out.w, fillNotebookF20(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f20.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f20.item.${i.key.replace('f20.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF20({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f20.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f20.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f20.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
