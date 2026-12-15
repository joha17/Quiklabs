/**
 * F21 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF21.json';
import { SIMULATED_ERRORS_F21, F21_SCENARIOS } from '../../practices/practice-f21/error-scenarios';
import { F21_STAGE_ORDER } from '../../practices/practice-f21/workflow.machine';
import { f21StageEvidence } from '../../practices/practice-f21/evidence';
import { evaluateF21 } from '../../practices/practice-f21/rubric';
import { CALC_FIELDS_F21, INSTRUMENTS_F21, MCQ1_OPTIONS_F21, MCQ2_OPTIONS_F21, QUESTIONS_F21, SETUP_FIELDS_F21, emptyF21Notebook } from '../../practices/practice-f21/notebook';
import { buildObjectsF21 } from '../../practices/practice-f21/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f21/feedback';
import { buildDemoScriptF21 } from '../../app/f21/demo/script';
import { fillNotebookF21, idealRouteF21, worldF21 } from '../helpersF21';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f21-world/world.ts', import.meta.url), 'utf8');

describe('F21 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f21', 'f21fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F21).toHaveLength(40);
    for (const e of SIMULATED_ERRORS_F21) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f21fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f21.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f21.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F21\(w, /.test(l) && !/errF21/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(40);
    for (const c of emitted) expect(has(`f21.ev.${c}`), c).toBe(true);
    // Banderas: las que se empujan en la lectura y las de la tabla bandera → error (FLAG_ERR).
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g), ...src.matchAll(/^ {2}([A-Z_]+): \['E\d\d'/gm), ...src.matchAll(/flags: \['([A-Z_]+)'\]/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(15);
    for (const f of flags) expect(has(`f21.flag.${f}`), f).toBe(true);
    for (const b of ['OVERHEAT']) expect(has(`f21.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F21_STAGE_ORDER) expect(has(`f21.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f21StageEvidence(worldF21(), emptyF21Notebook()))) expect(has(`f21.stageFlag.${f}`), f).toBe(true);
    expect(F21_SCENARIOS).toHaveLength(12);
    for (const id of F21_SCENARIOS) expect(has(`f21.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF21()) {
      expect(has(`f21.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f21.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F21) expect(has(`f21.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of SETUP_FIELDS_F21) expect(has(`f21.nb.setupF.${k}`), k).toBe(true);
    for (const k of CALC_FIELDS_F21) expect(has(`f21.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F21) expect(has(`f21.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F21) expect(has(`f21.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F21) expect(has(`f21.nb.mcq2Opt.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF21(121);
    const ev = evaluateF21(out.w, fillNotebookF21(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f21.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f21.item.${i.key.replace('f21.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF21({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f21.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f21.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f21.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
