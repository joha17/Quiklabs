/**
 * F25 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la mesada en cm (x–y).
 */
import { describe, expect, it } from 'vitest';
import { F25Controller, type PickHitF, type ViewAdapterF } from '../../engine/f25/controller';
import type { F25Host } from '../../engine/f25/host';
import type { F25Lab3D } from '../../engine/f25/F25Lab3D';
import type { F25Command } from '../../simulation/f25-world/commands';
import { dispatchF25 } from '../../simulation/f25-world/world';
import { GEOF25, diffSpot, jackSpot, probeSpot } from '../../simulation/f25-world/geometry';
import { objRoom } from '../../engine/f25/layout';
import { worldF25 } from '../helpersF25';

const G = GEOF25;

function setup() {
  const w = worldF25({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF25(w, { type: 'equipPpe', item, on: true });
  dispatchF25(w, { type: 'startWork' });
  const sent: F25Command[] = [];
  const notes: string[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F25Command) => (sent.push(c), dispatchF25(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: (_l: string, k: string) => notes.push(k), sound: () => undefined, onLens: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F25Host;
  const lab = { camera: { position: () => ({ x: 200, y: -200, z: 60 }), focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F25Lab3D;
  const c = new F25Controller(host, lab);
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

function click(c: F25Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F25Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20, before?: () => void) {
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

describe('F25 — controlador de gestos', () => {
  it('arrastrar un resistor a su zócalo lo enchufa; a otro lugar, vuelve a la bandeja', () => {
    const { w, c, sent, hitNext } = setup();
    const p = objRoom(w, 'r5');
    drag(c, hitNext, 'r5', 'body', p, { x: G.slots.rs[0], y: G.slots.rs[1] });
    expect(sent.some((x) => x.type === 'placePart' && x.id === 'r5' && x.slot === 'rs')).toBe(true);
    expect(w.slots.rs).toBe('r5');
    const q = objRoom(w, 'r5');
    drag(c, hitNext, 'r5', 'body', q, { x: 240, y: 50 });
    expect(w.slots.rs).toBeNull();
  });

  it('la bobina va a su zócalo; con el diodo en la mano, F lo da vuelta', () => {
    const { w, c, hitNext, notes } = setup();
    drag(c, hitNext, 'l300', 'body', objRoom(w, 'l300'), { x: G.slots.l[0], y: G.slots.l[1] });
    expect(w.slots.l).toBe('l300');
    drag(c, hitNext, 'd01', 'body', objRoom(w, 'd01'), { x: G.slots.d[0], y: G.slots.d[1] }, 20, () => {
      expect(c.onKeyDown('f', false)).toBe(true);
    });
    expect(notes).toContain('f25.hint.flippedRev');
    expect(w.slots.d).toBe('d01');
    expect(w.diodeReversed).toBe(true);
  });

  it('puntas, sonda diferencial y cable de la sonda de corriente', () => {
    const { w, c, hitNext } = setup();
    dispatchF25(w, { type: 'placePart', id: 'cs01', slot: 'sense' });
    dispatchF25(w, { type: 'placePart', id: 'l300', slot: 'l' });
    dispatchF25(w, { type: 'placePart', id: 'r5', slot: 'rs' });
    const [jx, jy] = jackSpot();
    drag(c, hitNext, 'ch2c', 'plug', objRoom(w, 'ch2c'), { x: jx, y: jy });
    expect(w.scope.ch2.plugged).toBe(true);
    const [dx, dy] = diffSpot('L')!;
    drag(c, hitNext, 'ch1p', 'body', objRoom(w, 'ch1p'), { x: dx, y: dy });
    expect(w.scope.ch1.at).toBe('L');
    const [px, py] = probeSpot('R')!;
    drag(c, hitNext, 'probes01', 'tips', objRoom(w, 'probes01'), { x: px, y: py });
    expect(w.meter.probes).toBe('R');
  });

  it('clics: fuente, modo, osciloscopio, conmutador y selector del multímetro', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, 'supply01', 'power');
    expect(w.supply.on).toBe(true);
    click(c, hitNext, 'supply01', 'mode');
    expect(w.supply.mode).toBe('square');
    click(c, hitNext, 'scope01', 'power');
    expect(w.scope.on).toBe(true);
    click(c, hitNext, 'scope01', 'trig');
    expect(w.scope.trigger).not.toBe('off');
    click(c, hitNext, 'switch01', 'contactC');
    expect(w.sw.pos).toBe('charge');
    click(c, hitNext, 'switch01', 'contactD');
    expect(w.sw.pos).toBe('discharge');
    click(c, hitNext, 'switch01', 'lever');
    expect(w.sw.pos).toBe('open');
    click(c, hitNext, 'dmm01', 'dial');
    expect(w.meter.mode).toBe('V');
  });

  it('perillas: arrastre vertical sobre la tensión de la fuente, la base de tiempo y los A/div', () => {
    const { w, c, hitNext } = setup();
    dispatchF25(w, { type: 'setSupplyV', v: 2 });
    drag(c, hitNext, 'supply01', 'volt', { x: 100, y: 100 }, { x: 100, y: 0 });
    expect(w.supply.setV).toBeCloseTo(7, 6);
    const t0 = w.scope.tdiv;
    drag(c, hitNext, 'scope01', 'tdiv', { x: 100, y: 100 }, { x: 100, y: 40 });
    expect(w.scope.tdiv).toBeGreaterThan(t0);
    const a0 = w.scope.ch2.adiv;
    drag(c, hitNext, 'scope01', 'adiv', { x: 100, y: 100 }, { x: 100, y: 50 });
    expect(w.scope.ch2.adiv).not.toBe(a0);
  });

  it('teclas: armar el osciloscopio y mover el conmutador', () => {
    const { w, c } = setup();
    dispatchF25(w, { type: 'scopePower', on: true });
    dispatchF25(w, { type: 'setTrigger', mode: 'rise' });
    expect(c.onKeyDown('a', false)).toBe(true);
    expect(w.scope.armed).toBe(true);
    c.onKeyDown('c', false);
    expect(w.sw.pos).toBe('charge');
    c.onKeyDown('o', false);
    expect(w.sw.pos).toBe('open');
  });
});
