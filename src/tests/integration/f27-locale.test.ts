/**
 * F27 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF27.json';
import { SIMULATED_ERRORS_F27, F27_SCENARIOS } from '../../practices/practice-f27/error-scenarios';
import { F27_STAGE_ORDER } from '../../practices/practice-f27/workflow.machine';
import { f27StageEvidence } from '../../practices/practice-f27/evidence';
import { evaluateF27 } from '../../practices/practice-f27/rubric';
import { CALC_FIELDS_F27, INSTRUMENTS_F27, MCQ1_OPTIONS_F27, MCQ2_OPTIONS_F27, MCQ3_OPTIONS_F27, QUESTIONS_F27, emptyF27Notebook } from '../../practices/practice-f27/notebook';
import { buildObjectsF27 } from '../../practices/practice-f27/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f27/feedback';
import { buildDemoScriptF27 } from '../../app/f27/demo/script';
import { FLAG_ERR_F27 } from '../../simulation/f27-world/world';
import { fillNotebookF27, idealRouteF27, worldF27 } from '../helpersF27';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f27-world/world.ts', import.meta.url), 'utf8');

describe('F27 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f27', 'f27fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F27).toHaveLength(46);
    for (const e of SIMULATED_ERRORS_F27) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f27fb.${code}`), ev).toBe(true);
    // Cada evento que el dominio emite como error de técnica tiene su error en la retroalimentación.
    const errEvents = new Set([...src.matchAll(/errF27\(w, '(E\d\d)', '([A-Z_]+)'/g)].map((m) => `${m[2]}:${m[1]}`));
    for (const [code, ev] of Object.values(FLAG_ERR_F27)) errEvents.add(`${ev}:${code}`);
    for (const x of errEvents) {
      const [ev, code] = x.split(':');
      expect(EVENT_ERR[ev], ev).toBe(code);
    }
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f27.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f27.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F27\(w, /.test(l) && !/errF27/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_0-9]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(25);
    for (const c of emitted) expect(has(`f27.ev.${c}`), c).toBe(true);
    for (const c of ['PPE_GOGGLES', 'PPE_COAT', 'PPE_SHOES', 'PPE_HAIR']) expect(has(`f27.ev.${c}`), c).toBe(true);
    for (const o of buildObjectsF27()) expect(has(`f27.ev.INSPECT_${o.kind.toUpperCase()}`), o.kind).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of [...flags, ...Object.keys(FLAG_ERR_F27)]) expect(has(`f27.flag.${f}`), f).toBe(true);
    const blocks = new Set([...src.matchAll(/block = \{ code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(blocks.size).toBe(2);
    for (const b of blocks) expect(has(`f27.safety.block.${b}`), b).toBe(true);
  });

  it('cada comando tiene su nombre (avisos de configuración cambiada durante el registro)', () => {
    const types = new Set([...readFileSync(new URL('../../simulation/f27-world/commands.ts', import.meta.url), 'utf8').matchAll(/\{ type: '([a-zA-Z0-9]+)'/g)].map((m) => m[1]));
    expect(types.size).toBeGreaterThan(30);
    for (const c of types) expect(has(`f27.cmdName.${c}`), c).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F27_STAGE_ORDER) expect(has(`f27.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f27StageEvidence(worldF27(), emptyF27Notebook()))) expect(has(`f27.stageFlag.${f}`), f).toBe(true);
    expect(F27_SCENARIOS).toHaveLength(12);
    for (const id of F27_SCENARIOS) expect(has(`f27.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF27()) {
      expect(has(`f27.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f27.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F27) expect(has(`f27.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of CALC_FIELDS_F27) expect(has(`f27.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F27) expect(has(`f27.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F27) expect(has(`f27.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F27) expect(has(`f27.nb.mcq2Opt.${k}`), k).toBe(true);
    for (const k of MCQ3_OPTIONS_F27) expect(has(`f27.nb.mcq3Opt.${k}`), k).toBe(true);
    for (const k of ['setup', 'comp', 'sweep', 'resonance', 'transient', 'calc', 'analysis', 'readings']) expect(has(`f27.nb.tab.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF27(127);
    const ev = evaluateF27(out.w, fillNotebookF27(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f27.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f27.item.${i.key.replace('f27.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
    // Retroalimentación de los ítems que la ruta ideal no muestra (cada error que puede nombrar un ítem).
    const rubric = readFileSync(new URL('../../practices/practice-f27/rubric.ts', import.meta.url), 'utf8');
    for (const m of rubric.matchAll(/'f27fb\.([A-Za-z0-9]+)'/g)) expect(has(`f27fb.${m[1]}`), m[1]).toBe(true);
    for (const m of rubric.matchAll(/item\('f27\.([A-Za-z0-9]+)'/g)) expect(has(`f27.item.${m[1]}`), m[1]).toBe(true);
    for (const m of rubric.matchAll(/(?:ok|inst)\((?:\[[^\]]*\], )?\[[^\]]*\], '([A-Za-z0-9]+)'/g)) {
      expect(has(`f27.item.${m[1]}`), m[1]).toBe(true);
      expect(has(`f27fb.${m[1]}`), m[1]).toBe(true);
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF27({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f27.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f27.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f27.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
