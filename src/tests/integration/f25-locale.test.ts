/**
 * F25 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF25.json';
import { SIMULATED_ERRORS_F25, F25_SCENARIOS } from '../../practices/practice-f25/error-scenarios';
import { F25_STAGE_ORDER } from '../../practices/practice-f25/workflow.machine';
import { f25StageEvidence } from '../../practices/practice-f25/evidence';
import { evaluateF25 } from '../../practices/practice-f25/rubric';
import { CALC_FIELDS_F25, INSTRUMENTS_F25, MCQ1_OPTIONS_F25, MCQ2_OPTIONS_F25, MCQ3_OPTIONS_F25, QUESTIONS_F25, emptyF25Notebook } from '../../practices/practice-f25/notebook';
import { buildObjectsF25 } from '../../practices/practice-f25/definition';
import { SHOW_INFO } from '../../app/f25/feedback';
import { buildDemoScriptF25 } from '../../app/f25/demo/script';
import { fillNotebookF25, idealRouteF25, worldF25 } from '../helpersF25';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f25-world/world.ts', import.meta.url), 'utf8');

describe('F25 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f25', 'f25fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F25).toHaveLength(40);
    expect(new Set(SIMULATED_ERRORS_F25.map((e) => e.id)).size).toBe(40);
    for (const e of SIMULATED_ERRORS_F25) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    // Cada errF25 del mundo nombra un error del catálogo.
    const codes = new Set([...src.matchAll(/errF25\(w, '(E\d\d)'/g)].map((m) => m[1]));
    for (const c of codes) expect(SIMULATED_ERRORS_F25.some((e) => e.id === `F25-${c}`), c).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f25.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f25.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F25\(w, /.test(l) && !/errF25/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(25);
    for (const c of emitted) expect(has(`f25.ev.${c}`), c).toBe(true);
    for (const o of buildObjectsF25()) expect(has(`f25.ev.INSPECT_${o.kind.toUpperCase()}`), o.kind).toBe(true);
    for (const [, ev] of Object.entries({ goggles: 'PPE_GOGGLES', coat: 'PPE_COAT', shoes: 'PPE_SHOES', hair: 'PPE_HAIR' })) expect(has(`f25.ev.${ev}`), ev).toBe(true);
    const flags = new Set([...src.matchAll(/\.push\('(?:ch[12]:)?([A-Z_]+)'\)/g)].map((m) => m[1]));
    for (const f of ['CLIPPED', 'ADJUSTED', 'SCALE_CHANGED']) flags.add(f);
    expect(flags.size).toBeGreaterThan(15);
    for (const f of flags) expect(has(`f25.flag.${f}`), f).toBe(true);
    const blocks = new Set([...src.matchAll(/block = \{ code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(blocks.size).toBe(2);
    for (const b of blocks) expect(has(`f25.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F25_STAGE_ORDER) expect(has(`f25.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f25StageEvidence(worldF25(), emptyF25Notebook()))) expect(has(`f25.stageFlag.${f}`), f).toBe(true);
    expect(F25_SCENARIOS).toHaveLength(12);
    for (const id of F25_SCENARIOS) expect(has(`f25.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF25()) {
      expect(has(`f25.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f25.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F25) expect(has(`f25.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of CALC_FIELDS_F25) expect(has(`f25.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F25) expect(has(`f25.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F25) expect(has(`f25.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F25) expect(has(`f25.nb.mcq2Opt.${k}`), k).toBe(true);
    for (const k of MCQ3_OPTIONS_F25) expect(has(`f25.nb.mcq3Opt.${k}`), k).toBe(true);
    for (const k of ['ppe', 'damage']) expect(has(`f25fb.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF25(125);
    const ev = evaluateF25(out.w, fillNotebookF25(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f25.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f25.item.${i.key.replace('f25.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF25({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f25.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f25.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f25.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
