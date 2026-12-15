/**
 * F29 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la mesada en cm (x–y).
 */
import { describe, expect, it } from 'vitest';
import { F29Controller, type PickHitF, type ViewAdapterF } from '../../engine/f29/controller';
import type { F29Host } from '../../engine/f29/host';
import type { F29Lab3D } from '../../engine/f29/F29Lab3D';
import type { F29Command } from '../../simulation/f29-world/commands';
import { dispatchF29 } from '../../simulation/f29-world/world';
import { GEOF29 } from '../../simulation/f29-world/geometry';
import { worldF29 } from '../helpersF29';

const G = GEOF29;

function setup() {
  const w = worldF29({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF29(w, { type: 'equipPpe', item, on: true });
  dispatchF29(w, { type: 'startWork' });
  const sent: F29Command[] = [];
  const notes: string[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F29Command) => (sent.push(c), dispatchF29(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: (_l: string, k: string) => notes.push(k), sound: () => undefined, onLens: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F29Host;
  const lab = { camera: { position: () => ({ x: 170, y: -150, z: 60 }), focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F29Lab3D;
  const c = new F29Controller(host, lab);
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
  return { w, c, sent, notes, hitNext };
}

function click(c: F29Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F29Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20) {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  for (let i = 1; i <= steps; i++) {
    c.frame(0.03);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  for (let i = 0; i < 10; i++) c.frame(0.03);
  c.onPointerUp();
}

describe('F29 · controlador', () => {
  it('los botones de la fuente y del lector mandan sus comandos', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, 'lamp01', 'power');
    expect(w.lamp.on).toBe(true);
    click(c, hitNext, 'lamp01', 'power');
    click(c, hitNext, 'lamp01', 'filter');
    expect(w.lamp.filter).not.toBe('green');
    click(c, hitNext, 'meter01', 'power');
    expect(w.detector.on).toBe(true);
    click(c, hitNext, 'meter01', 'range');
    expect(w.detector.range).toBe('low');
  });

  it('arrastrar el borde del disco destrabado lo gira el ángulo barrido (de a 0,5°)', () => {
    const { w, c, hitNext } = setup();
    if (w.platform.locked) click(c, hitNext, 'platform01', 'lock');
    expect(w.platform.locked).toBe(false);
    const r = 20;
    const p = (deg: number) => ({ x: G.P.x + r * Math.cos((deg * Math.PI) / 180), y: G.P.y + r * Math.sin((deg * Math.PI) / 180) });
    drag(c, hitNext, 'platform01', 'rim', p(10), p(40));
    expect(w.platform.angleDeg).toBeCloseTo(30, 5);
    expect((w.platform.angleDeg * 2) % 1).toBe(0);
  });

  it('el disco trabado no gira con el arrastre y avisa', () => {
    const { w, c, hitNext, notes } = setup();
    if (!w.platform.locked) click(c, hitNext, 'platform01', 'lock');
    expect(w.platform.locked).toBe(true);
    drag(c, hitNext, 'platform01', 'rim', { x: G.P.x + 20, y: G.P.y }, { x: G.P.x, y: G.P.y + 20 });
    expect(w.platform.angleDeg).toBe(0);
    expect(notes.some((k) => k.startsWith('f29.cmd.'))).toBe(true);
  });

  it('arrastrar el fotómetro lo lleva al ángulo del puntero alrededor del eje', () => {
    const { w, c, hitNext } = setup();
    drag(c, hitNext, 'detector01', 'head', { x: G.P.x + 15, y: G.P.y }, { x: G.P.x, y: G.P.y + 15 });
    expect(w.detector.psiDeg).toBeCloseTo(90, 5);
  });

  it('tomar el espejo y soltarlo sobre el disco lo coloca; el giro del elemento se manda una sola vez al soltar', () => {
    const { w, c, sent, hitNext } = setup();
    hitNext({ id: 'mirror01', part: 'body' });
    const o = w.objects.mirror01.pose;
    c.onPointerDown(o.x, o.y, 0);
    hitNext(null);
    for (let i = 1; i <= 30; i++) {
      c.onPointerMove(o.x + ((G.P.x - o.x) * i) / 30, o.y + ((G.P.y - o.y) * i) / 30);
      c.frame(0.03);
    }
    for (let i = 0; i < 30; i++) c.frame(0.03);
    c.onPointerUp();
    expect(w.platform.item).toBe('mirror');
    expect(w.objects.mirror01.support).toBe('platform01');
    const n0 = sent.filter((x) => x.type === 'rotateElement').length;
    const sk0 = w.platform.skewDeg;
    drag(c, hitNext, 'mirror01', 'body', { x: 500, y: 500 }, { x: 530, y: 500 });
    expect(sent.filter((x) => x.type === 'rotateElement').length - n0).toBe(1);
    expect(w.platform.skewDeg).toBeCloseTo(sk0 + 3, 1);
  });

  it('arrastrar un carro lo corre sobre el riel lo que avanza el puntero', () => {
    const { w, c, hitNext } = setup();
    const s0 = w.bench.carriages.object.s;
    drag(c, hitNext, 'objlamp01', 'carriage', { x: 300, y: G.bench.axisY }, { x: 280, y: G.bench.axisY });
    expect(w.bench.carriages.object.s).toBeCloseTo(s0 - 20, 5);
  });

  it('teclado: l enciende la fuente y + gira el disco destrabado 1°', () => {
    const { w, c, hitNext } = setup();
    c.onKeyDown('l', false);
    expect(w.lamp.on).toBe(true);
    if (w.platform.locked) click(c, hitNext, 'platform01', 'lock');
    c.onKeyDown('+', false);
    expect(w.platform.angleDeg).toBe(1);
  });
});
