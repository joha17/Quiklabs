/** Atlas — modelos: contrato común de los 86 procesos (repetible, serializable, sin valores inválidos y con todas sus fases). */
import { describe, expect, it } from 'vitest';
import { PARAMS, checkParam, paramDef, type ParamDef } from '../../atlas/params';
import { PROCESSES } from '../../atlas/processes';
import { MODELS } from '../../simulation/atlas-models';
import type { AtlasWorld } from '../../simulation/atlas-world/types';
import { createWorld, dispatch, observe, stepWorld, validate } from '../../simulation/atlas-world/world';
import { PROCESS_IDS, cmd, open, play } from '../helpersAtlas';

const MAY_BE_EMPTY = ['distanceNm', 'naMoved', 'kMoved', 'atpUsed', 'urineOsm'];
const STEADY_AT_REST = ['thermoregulation', 'calcium', 'autonomicRegulation', 'waterBalance', 'atpFatigue'];
const sound = (w: AtlasWorld, what: string) => {
  expect(validate(w), what).toEqual([]);
  // Lecturas que no existen en algún caso (un canal no gasta ATP; sin orina no hay osmolalidad): «sin dato», nunca un cero inventado.
  for (const r of observe(w)) if (!MAY_BE_EMPTY.includes(r.id)) expect(r.valid, `${what} · ${r.id}`).toBe(true);
  for (const r of observe(w)) if (!r.valid) expect(r.value).toBeNull();
};

describe('atlas · contrato de los modelos', () => {
  it.each(PROCESS_IDS)('%s: la misma semilla da el mismo estado y retomar desde JSON no lo cambia', (id) => {
    const a = play(open(id), 12);
    expect(play(open(id), 12)).toEqual(a);
    const half = JSON.parse(JSON.stringify(play(open(id), 5))) as AtlasWorld;
    expect(play(half, 7)).toEqual(a);
  });

  it.each(PROCESS_IDS)('%s: recorre todas sus fases; termina si es finito y sigue si es un ciclo', (id) => {
    const d = PROCESSES[id];
    let w = open(id);
    const seen = new Set<number>();
    for (let i = 0; i < 2800 && !w.model!.done; i++) {
      seen.add(w.model!.stage);
      w = stepWorld(w, 1);
      if (i % 40 === 0) sound(w, `${id} @ ${i}`);
    }
    seen.add(w.model!.stage);
    expect(Math.max(...seen)).toBeLessThan(d.stages[1]);
    expect(w.model!.done).toBe(!MODELS[d.model].loops);
    if (w.model!.done) expect(stepWorld(w, 50)).toBe(w);
  });

  it.each(PROCESS_IDS)('%s: soporta los extremos de cada parámetro', (id) => {
    for (const k of PROCESSES[id].params) {
      const p: ParamDef = paramDef(k)!;
      const values = p.kind === 'num' ? [p.min!, p.max!] : p.kind === 'flag' ? [!p.def] : p.options!;
      for (const v of values) sound(play(open(id, { [k]: v }), 25), `${id} · ${k}=${String(v)}`);
    }
  });

  it('el estado no cambia si se le consulta ni si se congela', () => {
    const w = play(open('heartCycle'), 3);
    const copy = JSON.stringify(w);
    observe(w);
    validate(w);
    stepWorld(w, 20);
    dispatch(w, { type: 'setParam', id: 'heartRate', value: 120 });
    expect(JSON.stringify(w)).toBe(copy);
  });

  it('«siguiente evento» llega a un evento nuevo o al final; si el proceso está estable, lo dice', () => {
    const steady: string[] = [];
    for (const id of PROCESS_IDS) {
      let w = open(id);
      for (let i = 0; i < 4 && !w.model!.done; i++) {
        const ev = w.model!.ev;
        const r = dispatch(w, { type: 'nextEvent' });
        if (!r.ok) { expect(r.code).toBe('STEADY'); expect(r.world).toBe(w); steady.push(id); break; }
        w = r.world;
        expect(w.model!.ev > ev || w.model!.done, `${id} · ${i}`).toBe(true);
      }
    }
    // Una regulación en su punto de equilibrio no tiene nada que corregir; en los demás siempre hay un siguiente evento.
    expect(steady.filter((id) => !STEADY_AT_REST.includes(id))).toEqual([]);
  });
});

describe('atlas · órdenes', () => {
  it('rechaza lo que no existe o está fuera de rango y deja el mundo igual', () => {
    const w = createWorld(1);
    const bad = [
      dispatch(w, { type: 'openProcess', processId: 'nada' }), dispatch(w, { type: 'openSession', sessionId: 'afh12' }), dispatch(w, { type: 'restart' }),
      dispatch(open('heartCycle'), { type: 'setParam', id: 'heartRate', value: 999 }), dispatch(open('heartCycle'), { type: 'setParam', id: 'meal', value: 60 }),
      dispatch(open('heartCycle'), { type: 'setParam', id: 'heartRate', value: Number.NaN }), dispatch(open('heartCycle'), { type: 'action', id: 'trim' }),
    ];
    expect(bad.map((r) => !r.ok && r.code)).toEqual(['UNKNOWN_PROCESS', 'UNKNOWN_SESSION', 'NO_PROCESS', 'OUT_OF_RANGE', 'UNKNOWN_PARAM', 'OUT_OF_RANGE', 'UNKNOWN_ACTION']);
    expect(bad[0].world).toBe(w);
  });

  it('un parámetro que pide reinicio queda pendiente hasta reiniciar', () => {
    let w = play(open('woundRepair'), 3);
    w = cmd(w, { type: 'setParam', id: 'woundDepth', value: 'superficial' });
    expect(w.pendingRestart).toEqual(['woundDepth']);
    expect(w.model!.p.woundDepth).toBe('deep');
    w = cmd(w, { type: 'restart' });
    expect(w.pendingRestart).toEqual([]);
    expect(w.model!.p.woundDepth).toBe('superficial');
    expect(w.model!.t).toBe(0);
  });

  it('cada parámetro parte de un valor válido', () => {
    for (const [k, d] of Object.entries(PARAMS)) expect(checkParam(k, d.def), k).toBeNull();
  });
});
