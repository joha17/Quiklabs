/**
 * F17 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la sala en cm sobre la mesada (x–y).
 */
import { describe, expect, it } from 'vitest';
import { F17Controller, type PickHitF, type ViewAdapterF } from '../../engine/f17/controller';
import type { F17Host } from '../../engine/f17/host';
import type { F17Lab3D } from '../../engine/f17/F17Lab3D';
import type { F17Command } from '../../simulation/f17-world/commands';
import { dispatchF17 } from '../../simulation/f17-world/world';
import { objRoom } from '../../engine/f17/layout';
import { worldF17 } from '../helpersF17';

function setup(cam = { x: 140, y: -200, z: 30 }) {
  const w = worldF17({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF17(w, { type: 'equipPpe', item, on: true });
  dispatchF17(w, { type: 'startWork' });
  const sent: F17Command[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F17Command) => (sent.push(c), dispatchF17(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: () => undefined, sound: () => undefined, onLens: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F17Host;
  const camera = { pos: cam };
  const lab = { camera: { position: () => camera.pos, focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F17Lab3D;
  const c = new F17Controller(host, lab);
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

function click(c: F17Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F17Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20) {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  for (let i = 1; i <= steps; i++) {
    c.frame(0.03);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  for (let i = 0; i < 10; i++) c.frame(0.03);
  c.onPointerUp();
}

const sentOf = (sent: F17Command[], type: F17Command['type']) => sent.filter((s) => s.type === type);

describe('F17 · controlador', () => {
  it('la perilla del generador cambia la carga con el arrastre vertical', () => {
    const { w, c, sent, hitNext } = setup();
    drag(c, hitNext, 'gen01', 'knob', { x: 100, y: 100 }, { x: 100, y: 0 });
    expect(sentOf(sent, 'setCharge').length).toBeGreaterThan(0);
    expect(w.gen.setNc).toBeCloseTo(10, 5);
  });

  it('arrastrar el carro a lo largo del riel cambia la separación', () => {
    const { w, c, sent, hitNext } = setup();
    const r0 = w.coulomb.railCm;
    drag(c, hitNext, 'sphereB', 'body', { x: 300, y: 300 }, { x: 290, y: 300 });
    expect(sentOf(sent, 'moveCarriage').length).toBeGreaterThan(0);
    expect(w.coulomb.railCm).toBeCloseTo(r0 - 10, 5);
  });

  it('la varilla de carga soltada sobre la esfera A la carga; la de tierra la descarga', () => {
    const { w, c, sent, hitNext } = setup();
    dispatchF17(w, { type: 'setCharge', nc: 10 });
    for (const [rod, type] of [['wand01', 'chargeSphere'], ['ground01', 'groundSphere']] as const) {
      const from = objRoom(w, rod);
      const to = objRoom(w, 'sphereA');
      drag(c, hitNext, rod, 'body', { x: from.x, y: from.y }, { x: to.x, y: to.y }, 30);
      for (let i = 0; i < 30; i++) c.frame(0.03);
      // Ya en la mano: el clic siguiente la suelta donde está.
      if (c.held) {
        hitNext({ id: 'sphereA' });
        c.onPointerDown(to.x, to.y, 0);
      }
      const last = sentOf(sent, type).pop() as { target: string } | undefined;
      expect(last?.target, rod).toBe('A');
      expect(w.objects[rod].support).toBe('bench');
    }
    expect(w.q.A).toBe(0);
    expect(w.ledger.delivered).toBeGreaterThan(0);
  });

  it('clics: traba, conector, cero del sensor, modo y COM del multímetro, punta y fuente', () => {
    const { w, c, sent, hitNext } = setup();
    click(c, hitNext, 'force01', 'plug');
    expect(w.force.connected).toBe(true);
    click(c, hitNext, 'force01', 'lock');
    expect(w.force.secured).toBe(true);
    click(c, hitNext, 'force01', 'zero');
    expect(sentOf(sent, 'zeroForce')).toHaveLength(1);
    const mode = w.meter.mode;
    click(c, hitNext, 'meter01', 'mode');
    expect(w.meter.mode).not.toBe(mode);
    click(c, hitNext, 'meter01', 'com');
    expect(sentOf(sent, 'connectCom')).toHaveLength(1);
    click(c, hitNext, 'tip01');
    expect(w.tip.pressed).toBe(true);
    click(c, hitNext, 'tip01');
    expect(w.tip.pressed).toBe(false);
    click(c, hitNext, 'source01', 'power');
    expect(sentOf(sent, 'supplyPower')).toHaveLength(1);
  });

  it('arrastrar la punta la mueve sobre el papel (y la levanta antes)', () => {
    const { w, c, sent, hitNext } = setup();
    dispatchF17(w, { type: 'pressTip', on: true });
    const px = w.tip.px;
    drag(c, hitNext, 'tip01', 'body', { x: 400, y: 30 }, { x: 410, y: 30 });
    expect(w.tip.pressed).toBe(false);
    expect(sentOf(sent, 'moveTip').length).toBeGreaterThan(0);
    expect(w.tip.px).toBeCloseTo(px + 10, 5);
  });

  it('la rueda sobre la perilla de la fuente sube la tensión', () => {
    const { w, c, hitNext } = setup();
    hitNext({ id: 'source01', part: 'knob' });
    c.onPointerMove(10, 10);
    const v0 = w.supply.setV;
    expect(c.onWheel(-1)).toBe(true);
    expect(w.supply.setV).toBeCloseTo(v0 + 0.1, 5);
  });

  it('teclas: F lee la fuerza y R la regla', () => {
    const { w, c, sent } = setup();
    dispatchF17(w, { type: 'connectForce', on: true });
    c.onKeyDown('f', false);
    c.onKeyDown('r', false);
    expect(sentOf(sent, 'readForce')).toHaveLength(1);
    expect(sentOf(sent, 'readRuler')).toHaveLength(1);
  });
});
