/**
 * F28 — textos: cada código del dominio (rechazos, eventos, banderas de calidad, bloqueos de seguridad), cada etapa,
 * escenario, objeto, componente e ítem de la rúbrica, cada clave fija que usa la interfaz y cada paso de la
 * demostración tiene su texto en español.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import es from '../../locales/es/practiceF28.json';
import { SIMULATED_ERRORS_F28, F28_SCENARIOS } from '../../practices/practice-f28/error-scenarios';
import { F28_STAGE_ORDER } from '../../practices/practice-f28/workflow.machine';
import { f28StageEvidence } from '../../practices/practice-f28/evidence';
import { evaluateF28 } from '../../practices/practice-f28/rubric';
import {
  CALC_FIELDS_F28, FILTER_COLORS_F28, INSTRUMENTS_F28, LINE_CHOICES_F28, MCQ1_OPTIONS_F28, MCQ2_OPTIONS_F28, QUESTIONS_F28, SETUP_FIELDS_F28, emptyF28Notebook,
} from '../../practices/practice-f28/notebook';
import { buildObjectsF28, F28_STATIONS } from '../../practices/practice-f28/definition';
import { EVENT_ERR, SHOW_INFO } from '../../app/f28/feedback';
import { buildDemoScriptF28 } from '../../app/f28/demo/script';
import { fillNotebookF28, idealRouteF28, worldF28 } from '../helpersF28';

const get = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), es);
const has = (path: string) => typeof get(path) === 'string' || Array.isArray(get(path));
const src = readFileSync(new URL('../../simulation/f28-world/world.ts', import.meta.url), 'utf8');

const filesUnder = (rel: string): string[] => {
  const dir = new URL(rel, import.meta.url);
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && /\.tsx?$/.test(d.name))
    .map((d) => readFileSync(`${d.parentPath ?? (d as unknown as { path: string }).path}/${d.name}`, 'utf8'));
};

describe('F28 · textos', () => {
  it('no pisa las claves globales', () => {
    expect(Object.keys(es).sort()).toEqual(['f28', 'f28fb']);
  });

  it('cada error simulado tiene retroalimentación y cada evento de error apunta a uno existente', () => {
    expect(SIMULATED_ERRORS_F28).toHaveLength(40);
    for (const e of SIMULATED_ERRORS_F28) expect(has(e.feedbackKey), e.feedbackKey).toBe(true);
    for (const [ev, code] of Object.entries(EVENT_ERR)) expect(has(`f28fb.${code}`), ev).toBe(true);
  });

  it('cada rechazo del dominio tiene texto', () => {
    const codes = new Set([...src.matchAll(/code: '([A-Z_]+)'/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(20);
    for (const c of [...codes, 'FAILED']) expect(has(`f28.cmd.${c}`), c).toBe(true);
  });

  it('cada evento que emite el mundo, las banderas de calidad y los bloqueos tienen texto', () => {
    for (const c of SHOW_INFO) expect(has(`f28.ev.${c}`), c).toBe(true);
    const lines = src.split('\n').filter((l) => /(emit|latch)F28\(w, /.test(l) && !/errF28/.test(l));
    const emitted = new Set(lines.flatMap((l) => [...l.matchAll(/'([A-Z][A-Z_]+)'/g)].map((m) => m[1])).filter((c) => !['INFO', 'WARN', 'ALERT', 'CRITICAL'].includes(c)));
    expect(emitted.size).toBeGreaterThan(40);
    for (const c of emitted) expect(has(`f28.ev.${c}`), c).toBe(true);
    for (const c of ['PPE_GOGGLES_MISSING', 'PPE_COAT_MISSING', 'PPE_SHOES_MISSING', 'HAIR_UNTIED']) expect(has(`f28.ev.${c}`), c).toBe(true);
    const flags = new Set([...src.matchAll(/(?:qf|flags|out)\.push\('([A-Z_]+)'\)/g)].map((m) => m[1]));
    expect(flags.size).toBeGreaterThan(10);
    for (const f of flags) expect(has(`f28.flag.${f}`), f).toBe(true);
    expect(has('f28.safety.block.EYE_EXPOSURE')).toBe(true);
  });

  it('etapas, banderas de evidencia, escenarios, objetos, estaciones y libreta tienen texto', () => {
    for (const s of F28_STAGE_ORDER) expect(has(`f28.stage.${s}`), s).toBe(true);
    for (const f of Object.keys(f28StageEvidence(worldF28(), emptyF28Notebook()))) expect(has(`f28.stageFlag.${f}`), f).toBe(true);
    expect(F28_SCENARIOS).toHaveLength(12);
    for (const id of F28_SCENARIOS) expect(has(`f28.scenario.${id}`), id).toBe(true);
    for (const o of buildObjectsF28()) {
      expect(has(`f28.obj.${o.id}`), o.id).toBe(true);
      expect(has(`f28.kind.${o.kind}`), o.kind).toBe(true);
    }
    for (const s of F28_STATIONS) expect(has(`f28.station.${s.id}`), s.id).toBe(true);
    for (const q of QUESTIONS_F28) expect(has(`f28.nb.f.analysis.${q}`), q).toBe(true);
    for (const k of ['hypothesis.question', 'hypothesis.prediction', 'contrastText', 'closure']) expect(has(`f28.nb.f.${k}`), k).toBe(true);
    for (const k of SETUP_FIELDS_F28) expect(has(`f28.nb.setupF.${k}`), k).toBe(true);
    for (const k of CALC_FIELDS_F28) expect(has(`f28.nb.calc.${k}`), k).toBe(true);
    for (const k of INSTRUMENTS_F28) expect(has(`f28.nb.inst.${k}`), k).toBe(true);
    for (const k of ['verified', 'hypothetical', 'pending']) expect(has(`f28.nb.st.${k}`), k).toBe(true);
    for (const k of ['setup', 'calib', 'distance', 'optics', 'calc', 'analysis', 'readings']) expect(has(`f28.nb.tab.${k}`), k).toBe(true);
    for (const k of MCQ1_OPTIONS_F28) expect(has(`f28.nb.mcq1Opt.${k}`), k).toBe(true);
    for (const k of MCQ2_OPTIONS_F28) expect(has(`f28.nb.mcq2Opt.${k}`), k).toBe(true);
    for (const k of ['mcq1', 'mcq2']) expect(has(`f28.nb.${k}`), k).toBe(true);
    for (const k of LINE_CHOICES_F28) expect(has(`f28.line.${k}`), k).toBe(true);
    for (const k of [...FILTER_COLORS_F28, 'AM0', 'AM15', 'X', 'lux', 'irr', 'bulb', 'panel', 'p1', 'p2', 'f', 'hg', 'fiber', 'solar', 'rail', 'supply', 'detector']) expect(has(`f28.word.${k}`), k).toBe(true);
    for (const k of ['readout01', 'lux01', 'supply01', 'ruler', 'ring', 'solar01']) expect(has(`f28.lens.of.${k}`), k).toBe(true);
    for (const k of ['sensor', 'filament', 'housing']) expect(has(`f28.lens.target.${k}`), k).toBe(true);
    for (const k of ['BASICS', 'TECHNIQUE', 'DIAGNOSIS']) expect(has(`f28.profile.${k}`), k).toBe(true);
    for (const k of ['REALISTIC', 'CURRICULAR']) expect(has(`f28.intro.sci.${k}`), k).toBe(true);
    for (const k of ['PRACTICE', 'GUIDED', 'EVALUATION', 'DEBUG']) expect(has(`f28.mode.${k}_desc`), k).toBe(true);
    for (const k of ['RUNNING', 'BLOCK']) expect(has(`f28.submit.b_${k}`), k).toBe(true);
  });

  it('cada clave fija que usa la interfaz existe', () => {
    const files = [...filesUnder('../../app/f28/'), ...filesUnder('../../engine/f28/'), ...filesUnder('../../practices/practice-f28/')];
    const keys = new Set(files.flatMap((f) => [...f.matchAll(/['"`](f28(?:fb)?\.[A-Za-z0-9_.]+[A-Za-z0-9_])['"`]/g)].map((m) => m[1])));
    expect(keys.size).toBeGreaterThan(150);
    const rubricItem = /^f28\.[a-zA-Z]+$/;
    for (const k of [...keys].filter((x) => !x.endsWith('.Exx'))) expect(has(rubricItem.test(k) && !has(k) ? `f28.item.${k.slice(4)}` : k), k).toBe(true);
  });

  it('componentes, ítems y retroalimentación de la rúbrica tienen texto', () => {
    const out = idealRouteF28(128);
    const ev = evaluateF28(out.w, fillNotebookF28(out.w, out.ids));
    for (const c of ev.components) {
      expect(has(`f28.comp.${c.id}`), c.id).toBe(true);
      for (const i of c.items) {
        expect(has(`f28.item.${i.key.replace('f28.', '')}`), i.key).toBe(true);
        if (i.feedbackKey) expect(has(i.feedbackKey), i.feedbackKey).toBe(true);
      }
    }
  });

  it('cada paso de la demostración tiene título y texto', () => {
    const steps = buildDemoScriptF28({ notebook: () => undefined, edit: () => undefined });
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const s of steps) {
      expect(has(`f28.demo.steps.${s.key}.title`), s.key).toBe(true);
      expect(has(`f28.demo.steps.${s.key}.text`), s.key).toBe(true);
      expect(has(`f28.demo.ui.part${s.part}`), s.part).toBe(true);
    }
  });
});
