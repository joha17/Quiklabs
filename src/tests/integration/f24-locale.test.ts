/**
 * F24 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica y cada paso de la demostración tiene su texto en español.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF24.json';
import { SIMULATED_ERRORS_F24, F24_SCENARIOS } from '../../practices/practice-f24/error-scenarios';
import { F24_STAGE_ORDER } from '../../practices/practice-f24/workflow.machine';
import { f24StageEvidence } from '../../practices/practice-f24/evidence';
import { evaluateF24 } from '../../practices/practice-f24/rubric';
import { CALC_FIELDS_F24, INSTRUMENTS_F24, MCQ1_OPTIONS_F24, MCQ2_OPTIONS_F24, QUESTIONS_F24, SETUP_FIELDS_F24, emptyF24Notebook } from '../../practices/practice-f24/notebook';
import { buildObjectsF24 } from '../../practices/practice-f24/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f24/feedback';
import { buildDemoScriptF24 } from '../../app/f24/demo/script';
import { fillNotebookF24, idealRouteF24, worldF24 } from '../helpersF24';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f24-world/world.ts', import.meta.url), 'utf8');

describe('F24 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f24', 'f24fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F24).toHaveLength(40);
    for (const e of SIMULATED_ERRORS_F24) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f24fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(has(`f24.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f24.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F24\(w, /.test(l) && !/errF24/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(40);
    for (const c of emitted) expect(has(`f24.ev.${c}`), c).toBe(true);
    const pushed = [...src.matchAll(/(?:qf|flags|out|f)\.push\(((?:'[A-Z_]+',? ?)+)\)/g)].flatMap((m) => [...m[1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]));
    const spread = [...src.matchAll(/\[\.\.\.flags, ((?:'[A-Z_]+',? ?)+)\]/g)].flatMap((m) => [...m[1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]));
    const flags = new Set([...pushed, ...spread]);
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f24.flag.${f}`), f).toBe(true);
    for (const b of ['INTERLOCK']) expect(has(`f24.safety.block.${b}`), b).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos y libreta tienen texto', () => {
    for (const s of F24_STAGE_ORDER) expect(has(`f24.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f24StageEvidence(worldF24(), emptyF24Notebook()))) expect(has(`f24.stageFlag.${f}`), f).toBe(true);
    expect(F24_SCENARIOS).toHaveLength(12);
    for (const id of F24_SCENARIOS) expect(has(`f24.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF24()) {
      expect(has(`f24.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f24.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const q of QUESTIONS_F24) expect(has(`f24.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of CALC_FIELDS_F24) expect(has(`f24.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F24) expect(has(`f24.nb.inst.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F24) expect(has(`f24.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F24) expect(has(`f24.nb.mcq2Opt.${k}`), k).toBe(true);
    for (const k of SETUP_FIELDS_F24) expect(has(`f24.nb.setupF.${k}`), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF24(124);
    const ev = evaluateF24(out.w, fillNotebookF24(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f24.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f24.item.${i.key.replace('f24.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF24({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(6);
    for (const s of steps) {
      expect(has(`f24.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f24.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f24.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });

  it('el panel de acciones, la libreta y el visor tienen sus textos', () => {
    const app = ['ActionPanelF24.tsx', 'NotebookPanelF24.tsx', 'LensF24.tsx', 'describe.ts', 'ReviewScreenF24.tsx', 'IntroScreenF24.tsx', 'HudF24.tsx', 'DialogsF24.tsx', 'feedback.ts']
      .map((f) => readFileSync(new URL(`../../app/f24/${f}`, import.meta.url), 'utf8')).join('\n');
    const keys = new Set([...app.matchAll(/'(f24(?:fb)?\.[A-Za-z0-9_.]+)'/g)].map((m) => m[1]).filter((k) => !k.endsWith('.')));
    expect(keys.size).toBeGreaterThan(80);
    for (const k of keys) expect(has(k), k).toBe(true);
    for (const t of ['readPeak', 'readFreq', 'readCurrent', 'readTorque', 'readPowerIn', 'readPowerOut']) expect(has(`f24.act.${t}`), t).toBe(true);
    for (const k of ['vrms', 'vdc', 'speed', 'peak', 'freq', 'current', 'torque', 'pin', 'pout']) expect(has(`f24.kindRead.${k}`), k).toBe(true);
    for (const k of ['vm01', 'tacho01', 'torque01', 'scope01']) expect(has(`f24.lens.of.${k}`), k).toBe(true);
  });
});
