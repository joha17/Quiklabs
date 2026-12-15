/**
 * F21 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la sala en cm sobre la mesada (x–y).
 */
import { describe, expect, it } from 'vitest';
import { F21Controller, type PickHitF, type ViewAdapterF } from '../../engine/f21/controller';
import type { F21Host } from '../../engine/f21/host';
import type { F21Lab3D } from '../../engine/f21/F21Lab3D';
import type { F21Command } from '../../simulation/f21-world/commands';
import { dispatchF21 } from '../../simulation/f21-world/world';
import { GEOF21, compassPoint, dipPoint } from '../../simulation/f21-world/geometry';
import { worldF21 } from '../helpersF21';

const G = GEOF21;

function setup(cam = { x: 170, y: -150, z: 60 }) {
  const w = worldF21({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF21(w, { type: 'equipPpe', item, on: true });
  dispatchF21(w, { type: 'startWork' });
  const sent: F21Command[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F21Command) => (sent.push(c), dispatchF21(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: () => undefined, sound: () => undefined, onLens: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F21Host;
  const camera = { pos: cam };
  const lab = { camera: { position: () => camera.pos, focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F21Lab3D;
  const c = new F21Controller(host, lab);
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
  return { w, c, sent, hitNext, camera };
}

function click(c: F21Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F21Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20) {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  for (let i = 1; i <= steps; i++) {
    c.frame(0.03);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  for (let i = 0; i < 20; i++) c.frame(0.03);
  c.onPointerUp();
}

describe('F21 — controlador', () => {
  it('arrastrar el carro lo mueve sobre la cuadrícula (pasos de 0,5 cm) y no sale de ±20 cm', () => {
    const { w, c, hitNext, sent } = setup();
    const p0 = { x: G.grid.cx + w.carriage.gx, y: G.grid.cy + w.carriage.gy };
    drag(c, hitNext, 'probe1', 'carriage', p0, { x: p0.x + 25, y: p0.y + 12.3 });
    expect(sent.some((s) => s.type === 'moveCarriage')).toBe(true);
    expect(w.carriage.gx).toBeCloseTo(-18 + 25, 5);
    expect(w.carriage.gy).toBeCloseTo(-18 + 12.5, 5);
    drag(c, hitNext, 'probe1', 'carriage', { x: 0, y: 0 }, { x: 200, y: 200 });
    expect(w.carriage.gx).toBe(G.grid.lim);
    expect(w.carriage.gy).toBe(G.grid.lim);
  });

  it('arrastre horizontal del vástago gira la sonda; la rueda la inclina; clic pone y quita la funda', () => {
    const { w, c, hitNext } = setup();
    drag(c, hitNext, 'probe1', 'stem', { x: 100, y: 100 }, { x: 280, y: 100 });
    expect(w.probes.p1.yawDeg).toBe(90);
    c.hovered = 'probe1';
    c.hoveredPart = 'stem';
    c.onWheel(-1);
    expect(w.probes.p1.pitchDeg).toBe(15);
    click(c, hitNext, 'probe1', 'stem');
    expect(w.probes.p1.sleeve).toBe(true);
    click(c, hitNext, 'probe1', 'sleeve');
    expect(w.probes.p1.sleeve).toBe(false);
  });

  it('llevar la brújula y el imán al tablero los apoya en la cuadrícula; la rueda gira el imán en la mano', () => {
    const { w, c, hitNext } = setup();
    const cp = compassPoint(w);
    drag(c, hitNext, 'compass01', 'body', { x: cp.x, y: cp.y }, { x: G.grid.cx + 10, y: G.grid.cy + 5 });
    expect(w.compass.onGrid).toBe(true);
    expect(w.compass.gx).toBe(10);
    expect(w.compass.gy).toBe(5);
    expect(w.objects.compass01.support).toBe('bench');
    // Imán: se toma de la bandeja, se gira 90° con la rueda y se suelta en el centro.
    hitNext({ id: 'magnet01', part: 'bar' });
    c.onPointerDown(G.tray.slotX, G.tray.slotY, 0);
    c.onPointerMove(G.tray.slotX + 10, G.tray.slotY);
    expect(c.held?.id).toBe('magnet01');
    for (let i = 0; i < 6; i++) c.onWheel(-1);
    for (let i = 1; i <= 20; i++) {
      c.frame(0.03);
      c.onPointerMove(G.tray.slotX + ((G.grid.cx - G.tray.slotX) * i) / 20, G.tray.slotY + ((G.grid.cy - G.tray.slotY) * i) / 20);
    }
    for (let i = 0; i < 30; i++) c.frame(0.03);
    c.onPointerUp();
    expect(w.magnet.onGrid).toBe(true);
    expect(w.magnet.gx).toBeCloseTo(0, 9);
    expect(w.magnet.gy).toBeCloseTo(0, 9);
    expect(w.magnet.deg).toBe(90);
    // Tomar el imán del tablero lo vuelve a su armadura mientras se lleva; soltarlo fuera lo deja en la bandeja.
    hitNext({ id: 'magnet01', part: 'bar' });
    c.onPointerDown(G.grid.cx, G.grid.cy, 0);
    c.onPointerMove(G.grid.cx + 10, G.grid.cy);
    expect(w.magnet.onGrid).toBe(false);
    for (let i = 1; i <= 20; i++) {
      c.frame(0.03);
      c.onPointerMove(G.grid.cx + 10 + i * 3, 20);
    }
    c.onPointerUp();
    expect(w.magnet.onGrid).toBe(false);
    expect(w.objects.magnet01.support).toBe('tray');
  });

  it('el acero se lleva a otro lugar de la mesada', () => {
    const { w, c, hitNext } = setup();
    drag(c, hitNext, 'iron01', 'block', { x: w.iron.x, y: w.iron.y }, { x: 530, y: 20 });
    expect(Math.abs(w.iron.x - 530)).toBeLessThan(1);
    expect(Math.abs(w.iron.y - 20)).toBeLessThan(1);
  });

  it('la lectura de la brújula usa la vista real: desde arriba sin paralaje, de costado con PARALLAX', () => {
    const { w, c, hitNext, camera } = setup();
    const cp = compassPoint(w);
    for (let i = 0; i < 400; i++) dispatchF21(w, { type: 'acknowledge' });
    camera.pos = { x: cp.x, y: cp.y, z: 40 };
    click(c, hitNext, 'compass01');
    let r = w.readings[w.readingOrder[w.readingOrder.length - 1]];
    expect(r.kind).toBe('heading');
    expect(r.qualityFlags).not.toContain('PARALLAX');
    camera.pos = { x: cp.x + 40, y: cp.y, z: 10 };
    click(c, hitNext, 'compass01');
    r = w.readings[w.readingOrder[w.readingOrder.length - 1]];
    expect(r.qualityFlags).toContain('PARALLAX');
  });

  it('inclinómetro: arrastrar el anillo lo gira; de frente se lee sin paralaje; el selector cambia el sitio', () => {
    const { w, c, hitNext, camera } = setup();
    const b0 = w.dip.betaDeg;
    drag(c, hitNext, 'dip01', 'ring', { x: 100, y: 100 }, { x: 140, y: 100 });
    expect(w.dip.betaDeg).toBe(b0 + 20);
    const p = dipPoint();
    const n = { x: Math.cos(w.dip.betaDeg * Math.PI / 180), y: -Math.sin(w.dip.betaDeg * Math.PI / 180) };
    const s = n.y <= 0 ? 1 : -1;
    camera.pos = { x: p.x + s * n.x * 30, y: p.y + s * n.y * 30, z: p.z };
    click(c, hitNext, 'dip01', 'ring');
    const r = w.readings[w.readingOrder[w.readingOrder.length - 1]];
    expect(r.kind).toBe('dip');
    expect(r.qualityFlags).not.toContain('PARALLAX');
    const site = w.params.site;
    click(c, hitNext, 'dip01', 'site');
    expect(w.params.site).not.toBe(site);
  });

  it('bobina: arrastre sobre una barra enrolla lados; los bornes y el inversor con clic; las perillas de la fuente', () => {
    const { w, c, hitNext } = setup();
    const s0 = w.coil.sides;
    drag(c, hitNext, 'frame01', 'barTop', { x: 100, y: 100 }, { x: 100 + 28 * 4 + 5, y: 100 });
    expect(w.coil.sides).toBe(s0 + 4);
    drag(c, hitNext, 'frame01', 'barTop', { x: 100, y: 100 }, { x: 100 - 28 * 2 - 5, y: 100 });
    expect(w.coil.sides).toBe(s0 + 2);
    drag(c, hitNext, 'frame01', 'barTop', { x: 100, y: 100 }, { x: 100 + 28 * 2 + 5, y: 100 });
    click(c, hitNext, 'frame01', 'termA');
    click(c, hitNext, 'frame01', 'termB');
    expect(w.coil.leadA && w.coil.leadB).toBe(true);
    expect(w.coil.polarity).toBe(0);
    click(c, hitNext, 'reverser01', 'lever');
    const p1 = w.coil.polarity;
    expect(Math.abs(p1)).toBe(1);
    click(c, hitNext, 'reverser01', 'lever');
    expect(w.coil.polarity).toBe(0);
    click(c, hitNext, 'reverser01', 'lever');
    expect(w.coil.polarity).toBe(-p1);
    drag(c, hitNext, 'supply01', 'iKnob', { x: 100, y: 200 }, { x: 100, y: 100 });
    expect(w.supply.iSet).toBeCloseTo(1, 5);
    click(c, hitNext, 'supply01', 'power');
    expect(w.supply.on).toBe(true);
    // Con la fuente encendida, enrollar se rechaza.
    const s1 = w.coil.sides;
    drag(c, hitNext, 'frame01', 'barTop', { x: 100, y: 100 }, { x: 160, y: 100 });
    expect(w.coil.sides).toBe(s1);
  });

  it('el teslámetro: encendido, tomas, cero y lectura de cada sonda con sus botones', () => {
    const { w, c, hitNext } = setup();
    if (!w.tesla.on) click(c, hitNext, 'teslameter01', 'power');
    expect(w.tesla.on).toBe(true);
    for (const [plug, id] of [['plug1', 'p1'], ['plug2', 'p2']] as const) if (!w.probes[id].connected) click(c, hitNext, 'teslameter01', plug);
    click(c, hitNext, 'probe1', 'stem');
    click(c, hitNext, 'teslameter01', 'zero1');
    expect(w.probes.p1.comp[w.tesla.rangeIdx]).not.toBeNull();
    click(c, hitNext, 'probe1', 'sleeve');
    click(c, hitNext, 'teslameter01', 'read1');
    const r = w.readings[w.readingOrder[w.readingOrder.length - 1]];
    expect(r.kind).toBe('field');
    expect(r.instrumentId).toBe('probe1');
  });
});
