/**
 * F18 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la mesada en cm (x–y).
 */
import { describe, expect, it } from 'vitest';
import { F18Controller, type PickHitF, type ViewAdapterF } from '../../engine/f18/controller';
import type { F18Host } from '../../engine/f18/host';
import type { F18Lab3D } from '../../engine/f18/F18Lab3D';
import type { F18Command } from '../../simulation/f18-world/commands';
import { dispatchF18, vernierF18 } from '../../simulation/f18-world/world';
import { GEOF18 } from '../../simulation/f18-world/geometry';
import { objRoom } from '../../engine/f18/layout';
import { worldF18 } from '../helpersF18';

const G = GEOF18;

function setup() {
  const w = worldF18({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF18(w, { type: 'equipPpe', item, on: true });
  dispatchF18(w, { type: 'startWork' });
  const sent: F18Command[] = [];
  const notes: string[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F18Command) => (sent.push(c), dispatchF18(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: (_l: string, k: string) => notes.push(k), sound: () => undefined, onLens: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F18Host;
  const lab = { camera: { position: () => ({ x: 200, y: -200, z: 60 }), focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F18Lab3D;
  const c = new F18Controller(host, lab);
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

function click(c: F18Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F18Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20, before?: () => void) {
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

describe('F18 — controlador de gestos', () => {
  it('arrastrar un resistor a su zócalo lo enchufa; a otro lugar, vuelve a la bandeja', () => {
    const { w, c, sent, hitNext } = setup();
    const p = objRoom(w, 'r100k');
    drag(c, hitNext, 'r100k', 'body', p, { x: G.slots.rs[0], y: G.slots.rs[1] });
    expect(sent.some((x) => x.type === 'placePart' && x.id === 'r100k' && x.slot === 'rs')).toBe(true);
    expect(w.slots.rs).toBe('r100k');
    const q = objRoom(w, 'r100k');
    drag(c, hitNext, 'r100k', 'body', q, { x: 200, y: 10 });
    expect(w.slots.rs).toBeNull();
  });

  it('con el capacitor en la mano, F lo da vuelta y se enchufa con el + hacia GND', () => {
    const { w, c, hitNext, notes } = setup();
    const p = objRoom(w, 'c10u');
    drag(c, hitNext, 'c10u', 'body', p, { x: G.slots.c[0], y: G.slots.c[1] }, 20, () => {
      expect(c.onKeyDown('f', false)).toBe(true);
    });
    expect(notes).toContain('f18.hint.flippedRev');
    expect(w.slots.c).toBe('c10u');
    expect(w.capReversed).toBe(true);
  });

  it('las sondas van a los bornes y la pinza de masa a GND', () => {
    const { w, c, hitNext } = setup();
    const py = (G.postY[0] + G.postY[1]) / 2;
    drag(c, hitNext, 'ch2p', 'body', objRoom(w, 'ch2p'), { x: G.posts.N2, y: py });
    expect(w.scope.ch2.tip).toBe('N2');
    drag(c, hitNext, 'ch1p', 'body', objRoom(w, 'ch1p'), { x: G.posts.N1, y: py });
    expect(w.scope.ch1.tip).toBe('N1');
    drag(c, hitNext, 'gnd01', 'body', objRoom(w, 'gnd01'), { x: G.posts.GND, y: py });
    expect(w.scope.ground).toBe('GND');
  });

  it('clics: fuente, modo, conmutador, llave, selector del multímetro, traba del carro y batería', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, 'supply01', 'power');
    expect(w.supply.on).toBe(true);
    click(c, hitNext, 'supply01', 'mode');
    expect(w.supply.mode).toBe('square');
    click(c, hitNext, 'switch01', 'contactC');
    expect(w.sw.pos).toBe('charge');
    click(c, hitNext, 'switch01', 'contactD');
    expect(w.sw.pos).toBe('discharge');
    click(c, hitNext, 'switch01', 'lever');
    expect(w.sw.pos).toBe('open');
    click(c, hitNext, 'switch01', 'key');
    expect(w.sw.key).toBe(true);
    click(c, hitNext, 'dmm01', 'dial');
    expect(w.meter.mode).toBe('V');
    click(c, hitNext, 'plates01', 'lock');
    expect(w.plates.locked).toBe(!worldF18().plates.locked);
    click(c, hitNext, 'battery01');
    expect(w.plates.battery).toBe(true);
  });

  it('perillas: arrastre vertical sobre la tensión de la fuente, la base de tiempo y el tornillo del carro', () => {
    const { w, c, sent, hitNext } = setup();
    dispatchF18(w, { type: 'setSupplyV', v: 2 });
    drag(c, hitNext, 'supply01', 'volt', { x: 100, y: 100 }, { x: 100, y: 0 });
    expect(w.supply.setV).toBeCloseTo(7, 6);
    const t0 = w.scope.tdiv;
    drag(c, hitNext, 'scope01', 'tdiv', { x: 100, y: 100 }, { x: 100, y: 40 });
    expect(w.scope.tdiv).toBeGreaterThan(t0);
    const g0 = vernierF18(w);
    drag(c, hitNext, 'plates01', 'knob', { x: 100, y: 100 }, { x: 100, y: 50 });
    expect(vernierF18(w)).toBeGreaterThan(g0);
    expect(sent.some((x) => x.type === 'setGap')).toBe(true);
  });

  it('teclas: armar el osciloscopio y mover el conmutador', () => {
    const { w, c } = setup();
    dispatchF18(w, { type: 'setTrigger', mode: 'rise' });
    expect(c.onKeyDown('a', false)).toBe(true);
    expect(w.scope.armed).toBe(true);
    c.onKeyDown('c', false);
    expect(w.sw.pos).toBe('charge');
    c.onKeyDown('o', false);
    expect(w.sw.pos).toBe('open');
  });
});
