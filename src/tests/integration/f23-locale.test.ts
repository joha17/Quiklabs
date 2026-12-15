/**
 * F23 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF23.json';
import { SIMULATED_ERRORS_F23, F23_SCENARIOS } from '../../practices/practice-f23/error-scenarios';
import { F23_STAGE_ORDER } from '../../practices/practice-f23/workflow.machine';
import { f23StageEvidence } from '../../practices/practice-f23/evidence';
import { evaluateF23 } from '../../practices/practice-f23/rubric';
import { CALC_FIELDS_F23, INSTRUMENTS_F23, MCQ1_OPTIONS_F23, MCQ2_OPTIONS_F23, QUESTIONS_F23, SIGNS_F23, SETUP_FIELDS_F23, emptyF23Notebook } from '../../practices/practice-f23/notebook';
import { buildObjectsF23 } from '../../practices/practice-f23/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f23/feedback';
import { FLAG_ERR_F23 } from '../../simulation/f23-world/world';
import { buildDemoScriptF23 } from '../../app/f23/demo/script';
import { fillNotebookF23, idealRouteF23, worldF23 } from '../helpersF23';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f23-world/world.ts', import.meta.url), 'utf8');

describe('F23 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f23', 'f23fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F23).toHaveLength(40);
    for (const e of SIMULATED_ERRORS_F23) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f23fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f23.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f23.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F23\(w, /.test(l) && !/errF23/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(30);
    for (const c of emitted) expect(has(`f23.ev.${c}`), c).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of Object.keys(FLAG_ERR_F23)) expect(has(`f23.flag.${f}`), f).toBe(true);
    for (const f of flags) expect(has(`f23.flag.${f}`), f).toBe(true);
    for (const b of ['MAGNET_THROWN']) expect(has(`f23.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F23_STAGE_ORDER) expect(has(`f23.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f23StageEvidence(worldF23(), emptyF23Notebook()))) expect(has(`f23.stageFlag.${f}`), f).toBe(true);
    expect(F23_SCENARIOS).toHaveLength(12);
    for (const id of F23_SCENARIOS) expect(has(`f23.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF23()) {
      expect(has(`f23.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f23.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F23) expect(has(`f23.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of SETUP_FIELDS_F23) expect(has(`f23.nb.setupF.${k}`), k).toBe(true);
    for (const k of CALC_FIELDS_F23) expect(has(`f23.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F23) expect(has(`f23.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F23) expect(has(`f23.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F23) expect(has(`f23.nb.mcq2Opt.${k}`), k).toBe(true);
    for (const k of SIGNS_F23) expect(has(`f23.nb.signOpt.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF23(123);
    const ev = evaluateF23(out.w, fillNotebookF23(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f23.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f23.item.${i.key.replace('f23.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF23({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f23.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f23.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f23.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
