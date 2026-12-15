/**
 * F26 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la mesada en cm (x–y).
 */
import { describe, expect, it } from 'vitest';
import { F26Controller, type PickHitF, type ViewAdapterF } from '../../engine/f26/controller';
import type { F26Host } from '../../engine/f26/host';
import type { F26Lab3D } from '../../engine/f26/F26Lab3D';
import type { F26Command } from '../../simulation/f26-world/commands';
import { dispatchF26 } from '../../simulation/f26-world/world';
import { GEOF26 } from '../../simulation/f26-world/geometry';
import { objRoom } from '../../engine/f26/layout';
import { worldF26 } from '../helpersF26';

const G = GEOF26;

function setup() {
  const w = worldF26({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF26(w, { type: 'equipPpe', item, on: true });
  dispatchF26(w, { type: 'startWork' });
  const sent: F26Command[] = [];
  const notes: string[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F26Command) => (sent.push(c), dispatchF26(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: (_l: string, k: string) => notes.push(k), sound: () => undefined, onLens: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F26Host;
  const lab = { camera: { position: () => ({ x: 200, y: -200, z: 60 }), focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F26Lab3D;
  const c = new F26Controller(host, lab);
  let next: PickHitF | null = null;
  const view: ViewAdapterF = {
    toBench: (sx, sy) => ({ x: sx, y: sy }),
    pick: () => next,
    viewW: () => 2000,
    setOrbitEnabled: () => undefined,
    edgePan: () => undefined,
  };
  c.view = view;
  const hitNext = (h: PickHitF | null) => (next = h);
  return { w, c, sent, hitNext, notes };
}

function click(c: F26Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F26Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20, before?: () => void) {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  hitNext(null);
  for (let i = 1; i <= steps; i++) {
    c.frame(0.03);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  for (let i = 0; i < 20; i++) c.frame(0.03);
  before?.();
  c.onPointerUp();
}

describe('F26 — controlador de gestos', () => {
  it('arrastrar el capacitor a su zócalo lo enchufa; a otro lugar, vuelve a la bandeja', () => {
    const { w, c, sent, hitNext } = setup();
    const p = objRoom(w, 'c47u');
    drag(c, hitNext, 'c47u', 'body', p, { x: G.slots.cp[0], y: G.slots.cp[1] });
    expect(sent.some((x) => x.type === 'placePart' && x.id === 'c47u' && x.slot === 'cp')).toBe(true);
    expect(w.slots.cp).toBe('c47u');
    const q = objRoom(w, 'c47u');
    drag(c, hitNext, 'c47u', 'body', q, { x: 200, y: 40 });
    expect(w.slots.cp).toBeNull();
  });

  it('la bobina solo entra en su zócalo', () => {
    const { w, c, hitNext } = setup();
    if (w.slots.l) {
      dispatchF26(w, { type: 'setScrews', on: false });
      dispatchF26(w, { type: 'placePart', id: w.slots.l, slot: null });
    }
    drag(c, hitNext, 'l220m', 'body', objRoom(w, 'l220m'), { x: G.slots.l[0], y: G.slots.l[1] });
    expect(w.slots.l).toBe('l220m');
  });

  it('con el electrolítico en la mano, F lo da vuelta y se enchufa con el + hacia GND', () => {
    const { w, c, hitNext, notes } = setup();
    if (w.slots.c) {
      dispatchF26(w, { type: 'setClips', on: false });
      dispatchF26(w, { type: 'placePart', id: w.slots.c, slot: null });
    }
    drag(c, hitNext, 'ce100', 'body', objRoom(w, 'ce100'), { x: G.slots.c[0], y: G.slots.c[1] }, 20, () => {
      expect(c.onKeyDown('f', false)).toBe(true);
    });
    expect(notes).toContain('f26.hint.flippedRev');
    expect(w.slots.c).toBe('ce100');
    expect(w.capReversed).toBe(true);
  });

  it('la punta del CH1 va a un borne, la masa a GND y la pinza al bucle de la bobina', () => {
    const { w, c, hitNext } = setup();
    const py = (G.postY[0] + G.postY[1]) / 2;
    drag(c, hitNext, 'ch1p', 'body', objRoom(w, 'ch1p'), { x: G.posts.C, y: py });
    expect(w.scope.ch1.tip).toBe('C');
    drag(c, hitNext, 'gnd01', 'body', objRoom(w, 'gnd01'), { x: G.posts.GND, y: py });
    expect(w.scope.ground).toBe('GND');
    drag(c, hitNext, 'clamp01', 'body', objRoom(w, 'clamp01'), { x: G.loops.L[0], y: G.loops.L[1] });
    expect(w.clamp.at).toBe('L');
  });

  it('las puntas del multímetro van sobre el capacitor', () => {
    const { w, c, hitNext } = setup();
    if (!w.slots.c) dispatchF26(w, { type: 'placePart', id: 'c100u', slot: 'c' });
    drag(c, hitNext, 'probes01', 'body', objRoom(w, 'probes01'), { x: G.slots.c[0], y: G.slots.c[1] + 4 });
    expect(['C', 'none']).toContain(w.meter.probes);
  });

  it('clics: fuente, palancas, barrera, presillas, tornillos, osciloscopio, multímetro y pinza', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, 'supply01', 'power');
    expect(w.supply.on).toBe(true);
    click(c, hitNext, 'supply01', 'power');
    click(c, hitNext, 'switch01', 'lever1');
    expect(w.sw.s1).toBe(true);
    click(c, hitNext, 'switch01', 'lever1');
    click(c, hitNext, 'switch01', 'lever2');
    expect(w.sw.s2).toBe(true);
    click(c, hitNext, 'switch01', 'lever2');
    click(c, hitNext, 'switch01', 'key');
    expect(w.sw.key).toBe(true);
    const clips = w.clips;
    click(c, hitNext, 'board01', 'clipL');
    expect(w.clips).toBe(!clips);
    const screws = w.screws;
    click(c, hitNext, 'board01', 'screw1');
    expect(w.screws).toBe(!screws);
    click(c, hitNext, 'scope01', 'power');
    expect(w.scope.on).toBe(true);
    const trig = w.scope.trigger;
    click(c, hitNext, 'scope01', 'trig');
    expect(w.scope.trigger).not.toBe(trig);
    click(c, hitNext, 'dmm01', 'dial');
    expect(w.meter.mode).not.toBe('off');
    click(c, hitNext, 'clamp01', 'zero');
    expect(w.clamp.zeroed).toBe(true);
    const dir = w.clamp.dir;
    click(c, hitNext, 'clamp01', 'arrow');
    expect(w.clamp.dir).toBe(-dir);
  });

  it('perillas: arrastre vertical sobre la tensión de la fuente, la base de tiempo y el V/div', () => {
    const { w, c, hitNext } = setup();
    dispatchF26(w, { type: 'setSupplyV', v: 2 });
    drag(c, hitNext, 'supply01', 'volt', { x: 100, y: 100 }, { x: 100, y: 40 });
    expect(w.supply.setV).toBeCloseTo(5, 6);
    const t0 = w.scope.tdiv;
    drag(c, hitNext, 'scope01', 'tdiv', { x: 100, y: 100 }, { x: 100, y: 40 });
    expect(w.scope.tdiv).not.toBe(t0);
    const v0 = w.scope.ch1.vdiv;
    drag(c, hitNext, 'scope01', 'vdiv1', { x: 100, y: 100 }, { x: 100, y: 40 });
    expect(w.scope.ch1.vdiv).not.toBe(v0);
  });

  it('teclas: S1, S2, barrera y armar el osciloscopio', () => {
    const { w, c } = setup();
    dispatchF26(w, { type: 'scopePower', on: true });
    dispatchF26(w, { type: 'setTrigger', mode: 'rise' });
    expect(c.onKeyDown('a', false)).toBe(true);
    expect(w.scope.armed).toBe(true);
    c.onKeyDown('1', false);
    expect(w.sw.s1).toBe(true);
    c.onKeyDown('1', false);
    c.onKeyDown('2', false);
    expect(w.sw.s2).toBe(true);
    c.onKeyDown('d', false);
    expect(w.sw.key).toBe(true);
  });

  it('con una pieza en la mano, X la suelta a la altura actual (caída) y no decide el ratón', () => {
    const { w, c, hitNext, sent } = setup();
    hitNext({ id: 'c47u', part: 'body' });
    const p = objRoom(w, 'c47u');
    c.onPointerDown(p.x, p.y, 0);
    hitNext(null);
    for (let i = 1; i <= 10; i++) {
      c.frame(0.03);
      c.onPointerMove(p.x + i * 2, p.y + 10);
    }
    expect(c.held?.id).toBe('c47u');
    expect(c.onKeyDown('x', false)).toBe(true);
    expect(sent.some((x) => x.type === 'dropPart' && x.id === 'c47u')).toBe(true);
    c.onPointerUp();
  });
});
