/**
 * F17 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF17.json';
import { SIMULATED_ERRORS_F17, F17_SCENARIOS } from '../../practices/practice-f17/error-scenarios';
import { F17_STAGE_ORDER } from '../../practices/practice-f17/workflow.machine';
import { f17StageEvidence } from '../../practices/practice-f17/evidence';
import { evaluateF17 } from '../../practices/practice-f17/rubric';
import { CALC_FIELDS_F17, INSTRUMENTS_F17, MCQ_KEYS_F17, MCQ_OPTIONS_F17, QUESTIONS_F17, SENSES_F17, SETUP_FIELDS_F17, emptyF17Notebook } from '../../practices/practice-f17/notebook';
import { buildObjectsF17 } from '../../practices/practice-f17/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f17/feedback';
import { buildDemoScriptF17 } from '../../app/f17/demo/script';
import { fillNotebookF17, idealRouteF17, worldF17 } from '../helpersF17';
import { FLAG_ERR_F17 } from '../../simulation/f17-world/world';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f17-world/world.ts', import.meta.url), 'utf8');

describe('F17 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f17', 'f17fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F17).toHaveLength(40);
    for (const [f, [code]] of Object.entries(FLAG_ERR_F17)) expect(has(`f17fb.${code}`), f).toBe(true);
    for (const e of SIMULATED_ERRORS_F17) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f17fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]).concat(['OVERVOLTAGE', 'METER_SHORT']));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f17.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f17.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F17\(w, /.test(l) && !/errF17/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(40);
    for (const c of ['PPE_GOGGLES_MISSING', 'PPE_COAT_MISSING', 'PPE_SHOES_MISSING', 'PPE_HAIR_MISSING']) expect(has(`f17.ev.${c}`), c).toBe(true);
    for (const c of emitted) expect(has(`f17.ev.${c}`), c).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f17.flag.${f}`), f).toBe(true);
    for (const b of ['OVERVOLTAGE', 'METER_SHORT']) expect(has(`f17.safety.block.${b}`), b).toBe(true);
  });

  it('estaciones, visores y acciones con parámetros tienen texto', () => {
    for (const s of ['A', 'B', 'C', 'D', 'E', 'F']) expect(has(`f17.station.${s}`), s).toBe(true);
    for (const l of ['ruler', 'gen01', 'force01', 'probemeter01', 'electrometer01', 'source01', 'meter01']) expect(has(`f17.lens.of.${l}`), l).toBe(true);
    for (const k of ['+', '-', 'null']) expect(has(`f17.lead.${k}`), k).toBe(true);
    for (const k of ['elecL', 'elecR', 'null']) expect(has(`f17.com.${k}`), k).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F17_STAGE_ORDER) expect(has(`f17.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f17StageEvidence(worldF17(), emptyF17Notebook()))) expect(has(`f17.stageFlag.${f}`), f).toBe(true);
    expect(F17_SCENARIOS).toHaveLength(12);
    for (const id of F17_SCENARIOS) expect(has(`f17.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF17()) {
      expect(has(`f17.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f17.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F17) expect(has(`f17.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of SETUP_FIELDS_F17) expect(has(`f17.nb.setupF.${k}`), k).toBe(true);
    for (const k of CALC_FIELDS_F17) expect(has(`f17.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F17) expect(has(`f17.nb.inst.${k}`), k).toBe(true);
    for (const q of MCQ_KEYS_F17) {
      expect(has(`f17.nb.${q}`), q).toBe(true);
      for (const k of MCQ_OPTIONS_F17[q]) expect(has(`f17.nb.${q}Opt.${k}`), `${q}.${k}`).toBe(true);
    }
    for (const k of SENSES_F17) expect(has(`f17.nb.senseOpt.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF17(117);
    const ev = evaluateF17(out.w, fillNotebookF17(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f17.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f17.item.${i.key.replace('f17.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF17({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f17.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f17.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f17.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
