/**
 * F22 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la sala en cm (en la mesada, x–y; en el plano vertical
 * del entrehierro, x–z).
 */
import { describe, expect, it } from 'vitest';
import { F22Controller, type PickHitF, type ViewAdapterF } from '../../engine/f22/controller';
import type { F22Host } from '../../engine/f22/host';
import type { F22Lab3D } from '../../engine/f22/F22Lab3D';
import type { F22Command } from '../../simulation/f22-world/commands';
import { dispatchF22 } from '../../simulation/f22-world/world';
import { worldF22 } from '../helpersF22';

function setup() {
  const w = worldF22({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF22(w, { type: 'equipPpe', item, on: true });
  dispatchF22(w, { type: 'startWork' });
  const sent: F22Command[] = [];
  const lenses: string[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F22Command) => (sent.push(c), dispatchF22(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: () => undefined, sound: () => undefined, onLens: (l: string) => lenses.push(l),
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F22Host;
  const camera = { pos: { x: 120, y: -200, z: 30 } };
  const lab = { camera: { position: () => camera.pos, focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F22Lab3D;
  const c = new F22Controller(host, lab);
  let next: PickHitF | null = null;
  const view: ViewAdapterF = {
    toBench: (sx, sy) => ({ x: sx, y: sy }),
    toWall: (sx, sy) => ({ x: sx, z: sy }),
    pick: () => next,
    viewW: () => 2000,
    setOrbitEnabled: () => undefined,
    edgePan: () => undefined,
  };
  c.view = view;
  const hitNext = (h: PickHitF | null) => (next = h);
  return { w, c, sent, lenses, hitNext };
}

function click(c: F22Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F22Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20) {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  for (let i = 1; i <= steps; i++) {
    c.frame(0.03);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  c.onPointerUp();
}

describe('F22 — controlador', () => {
  it('cables: tomar un cable y hacer clic en el borne lo enchufa; el rojo va al amperímetro', () => {
    const { w, c, hitNext, sent } = setup();
    click(c, hitNext, 'ammeter01', 'jackA');
    expect(w.leads.red.to).toBe('ammeter');
    click(c, hitNext, 'leads01', 'black');
    click(c, hitNext, 'stand01', 'jack');
    expect(w.leads.black.to).toBe('holder');
    click(c, hitNext, 'leads01', 'blue');
    click(c, hitNext, 'stand01', 'jack');
    expect(w.leads.blue.to).toBe('holder');
    expect(sent.filter((s) => s.type === 'connectLead')).toHaveLength(3);
  });

  it('el cable negro al borne − es un cortocircuito real (el controlador no lo impide)', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, 'leads01', 'black');
    click(c, hitNext, 'source01', 'minus');
    expect(w.leads.black.to).toBe('srcMinus');
  });

  it('perillas: arrastrar la de la fuente sube la corriente; la rueda la cambia de a 0,05 A', () => {
    const { w, c, hitNext } = setup();
    drag(c, hitNext, 'source01', 'knob', { x: 100, y: 200 }, { x: 100, y: 50 });
    expect(w.source.iSet).toBeCloseTo(1.5, 2);
    hitNext({ id: 'source01', part: 'knob' });
    c.onPointerMove(100, 100);
    c.onWheel(-1);
    expect(w.source.iSet).toBeCloseTo(1.55, 2);
  });

  it('el brazo se arrastra en el plano del entrehierro (la mitad del recorrido de la mano) y no baja de su mínimo', () => {
    const { w, c, hitNext } = setup();
    const z0 = w.stand.armZ;
    drag(c, hitNext, 'stand01', 'arm', { x: 125, y: 30 }, { x: 125, y: 20 });
    expect(w.stand.armZ).toBeCloseTo(z0 - 5, 1);
    drag(c, hitNext, 'stand01', 'arm', { x: 125, y: 30 }, { x: 125, y: -100 });
    expect(w.stand.armZ).toBeGreaterThan(5);
  });

  it('placas desde la gradilla, traba con clic, imanes de la caja al portaimanes', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, 'rack01', 'slotp3');
    expect(w.stand.plate).toBe('p3');
    click(c, hitNext, 'stand01', 'clamp');
    expect(w.stand.clamped).toBe(true);
    const n = w.magnets.n;
    click(c, hitNext, 'magnets01');
    expect(w.magnets.n).toBe(n - 1);
    click(c, hitNext, 'magbox01');
    expect(w.magnets.n).toBe(n);
  });

  it('goniómetro: trabado no gira (pista); destrabado el arrastre gira de a grados enteros', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, 'rod01');
    expect(w.stage.mount).toBe('rod');
    const th = w.stage.theta;
    drag(c, hitNext, 'stage01', 'dial', { x: 300, y: 30 }, { x: 360, y: 30 });
    expect(w.stage.theta).toBe(th);
    click(c, hitNext, 'stage01', 'lock');
    expect(w.stage.locked).toBe(false);
    drag(c, hitNext, 'stage01', 'dial', { x: 300, y: 30 }, { x: 360, y: 30 });
    expect(w.stage.theta).toBe(th + 30);
  });

  it('las lecturas abren el visor del instrumento; las teclas leen', () => {
    const { c, hitNext, lenses, sent } = setup();
    click(c, hitNext, 'balance01');
    click(c, hitNext, 'ammeter01');
    expect(lenses).toEqual(['balance01', 'ammeter01']);
    c.onKeyDown('b', false);
    expect(sent.at(-1)?.type).toBe('readField');
    c.onKeyDown('o', false);
    expect(sent.at(-1)).toEqual({ type: 'sourceOutput', on: true });
  });

  it('el termómetro se lleva con la mano y queda sobre la mesada', () => {
    const { w, c, hitNext } = setup();
    const x0 = w.objects.thermo01.pose.x;
    drag(c, hitNext, 'thermo01', 'body', { x: x0, y: 11 }, { x: x0 + 20, y: 11 });
    for (let i = 0; i < 20; i++) c.frame(0.03);
    c.onPointerDown(x0 + 20, 11, 0);
    c.onPointerUp();
    expect(w.objects.thermo01.pose.z).toBeGreaterThanOrEqual(0);
  });
});
