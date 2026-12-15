/**
 * F29 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF29.json';
import { SIMULATED_ERRORS_F29, F29_SCENARIOS } from '../../practices/practice-f29/error-scenarios';
import { F29_STAGE_ORDER } from '../../practices/practice-f29/workflow.machine';
import { f29StageEvidence } from '../../practices/practice-f29/evidence';
import { evaluateF29 } from '../../practices/practice-f29/rubric';
import { CALC_FIELDS_F29, INSTRUMENTS_F29, MCQ1_OPTIONS_F29, MCQ2_OPTIONS_F29, QUESTIONS_F29, SETUP_FIELDS_F29, emptyF29Notebook } from '../../practices/practice-f29/notebook';
import { buildObjectsF29 } from '../../practices/practice-f29/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f29/feedback';
import { buildDemoScriptF29 } from '../../app/f29/demo/script';
import { fillNotebookF29, idealRouteF29, worldF29 } from '../helpersF29';
import { FLAG_ERR_F29 } from '../../simulation/f29-world/world';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f29-world/world.ts', import.meta.url), 'utf8');

describe('F29 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f29', 'f29fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F29).toHaveLength(46);
    for (const e of SIMULATED_ERRORS_F29) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f29fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f29.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f29.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F29\(w, /.test(l) && !/errF29/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(30);
    for (const c of emitted) expect(has(`f29.ev.${c}`), c).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f29.flag.${f}`), f).toBe(true);
    const blocks = new Set([...src.matchAll(/block = \{ code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(blocks.size).toBeGreaterThan(0);
    for (const b of blocks) expect(has(`f29.safety.block.${b}`), b).toBe(true);
    // Banderas que agregan los mapas de error (FLAG_ERR) y los avisos de los informes.
    for (const f of Object.keys(FLAG_ERR_F29)) expect(has(`f29.flag.${f}`), f).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F29_STAGE_ORDER) expect(has(`f29.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f29StageEvidence(worldF29(), emptyF29Notebook()))) expect(has(`f29.stageFlag.${f}`), f).toBe(true);
    expect(F29_SCENARIOS).toHaveLength(12);
    for (const id of F29_SCENARIOS) expect(has(`f29.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF29()) {
      expect(has(`f29.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f29.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F29) expect(has(`f29.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of SETUP_FIELDS_F29) expect(has(`f29.nb.setupF.${k}`), k).toBe(true);
    for (const k of CALC_FIELDS_F29) expect(has(`f29.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F29) expect(has(`f29.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F29) expect(has(`f29.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F29) expect(has(`f29.nb.mcq2Opt.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF29(129);
    const ev = evaluateF29(out.w, fillNotebookF29(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f29.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f29.item.${i.key.replace('f29.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF29({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f29.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f29.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f29.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });

  it('cada clave literal que usan la app y el motor de F29 existe', () => {
    const files = ['ActionPanelF29.tsx', 'LensF29.tsx', 'DialogsF29.tsx', 'IntroScreenF29.tsx', 'ReviewScreenF29.tsx', 'NotebookPanelF29.tsx', 'HudF29.tsx', 'LabScreenF29.tsx', 'LabCanvasF29.tsx', 'describe.ts', 'feedback.ts', 'demo/DemoPanelF29.tsx']
      .map((f) => readFileSync(new URL(`../../app/f29/${f}`, import.meta.url), 'utf8'))
      .concat(readFileSync(new URL('../../engine/f29/controller.ts', import.meta.url), 'utf8'));
    const keys = new Set(files.flatMap((t) => [...t.matchAll(/'(f29(?:fb)?\.[A-Za-z0-9_.]+)'/g)].map((m) => m[1])).filter((k) => !k.endsWith('.')));
    expect(keys.size).toBeGreaterThan(100);
    for (const k of keys) expect(has(k), k).toBe(true);
    for (const b of ['incident', 'reflected', 'refracted']) expect(has(`f29.act.detTo.${b}`), b).toBe(true);
    for (const k of ['filter_none', 'filter_red', 'filter_green', 'filter_blue', 'slit_single', 'slit_multi', 'range_high', 'range_low', 'item_mirror', 'item_block', 'face_flat', 'face_curved', 'mounted_concave', 'mounted_convex', 'aperture_small', 'aperture_large']) expect(has(`f29.desc.${k}`), k).toBe(true);
    for (const k of ['disc', 'meter01', 'rail', 'screen01']) expect(has(`f29.lens.of.${k}`), k).toBe(true);
    for (const k of ['setup', 'refl', 'refr', 'crit', 'mirror', 'calc', 'analysis', 'readings']) expect(has(`f29.nb.tab.${k}`), k).toBe(true);
    for (const k of ['A', 'B', 'C', 'D', 'E']) expect(has(`f29.station.${k}`), k).toBe(true);
    for (const k of ['PRACTICE', 'GUIDED', 'EVALUATION', 'DEBUG']) expect(has(`f29.mode.${k}_desc`), k).toBe(true);
    for (const k of ['BASICS', 'TECHNIQUE', 'DIAGNOSIS']) expect(has(`f29.profile.${k}`), k).toBe(true);
    for (const k of ['RUNNING', 'BLOCK']) expect(has(`f29.submit.b_${k}`), k).toBe(true);
  });
});
