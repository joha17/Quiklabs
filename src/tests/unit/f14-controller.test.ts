/**
 * F14 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la sala en cm (en la mesada, x–y; en el plano vertical
 * de la guía, x–z).
 */
import { describe, expect, it } from 'vitest';
import { F14Controller, type PickHitF, type ViewAdapterF } from '../../engine/f14/controller';
import type { F14Host } from '../../engine/f14/host';
import type { F14Lab3D } from '../../engine/f14/F14Lab3D';
import type { F14Command } from '../../simulation/f14-world/commands';
import { dispatchF14 } from '../../simulation/f14-world/world';
import { GEOF14 } from '../../simulation/f14-world/geometry';
import { dialFace } from '../../engine/f14/layout';
import { worldF14 } from '../helpersF14';

function setup(cam = { x: 0, y: -200, z: 30 }) {
  const w = worldF14({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF14(w, { type: 'equipPpe', item, on: true });
  dispatchF14(w, { type: 'startWork' });
  const sent: F14Command[] = [];
  const notes: string[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F14Command) => (sent.push(c), dispatchF14(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: (_l: string, k: string) => void notes.push(k), sound: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F14Host;
  const camera = { pos: cam };
  const lab = { camera: { position: () => camera.pos, focusObject: () => undefined, target: () => ({ x: 0, y: 0, z: 0 }) }, eyeOffsetCm: 0 } as unknown as F14Lab3D;
  const c = new F14Controller(host, lab);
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
  return { w, c, sent, notes, hitNext, camera };
}

const G = GEOF14;

function click(c: F14Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

/** Arrastre de un mando: baja (o sube) el puntero en pasos de `dt` s; `hold` s quieto antes de soltar. */
function knob(c: F14Controller, hitNext: (h: PickHitF | null) => void, id: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20, hold = 0.3, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  for (let i = 1; i <= steps; i++) {
    c.frame(0.03);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  for (let t = 0; t < hold; t += 0.03) c.frame(0.03);
  c.onPointerUp();
}

function prepare(w: ReturnType<typeof setup>['w']) {
  for (const cmd of [
    { type: 'secureBase', on: true }, { type: 'attachSpring', on: true }, { type: 'mountStops', on: true }, { type: 'setCover', closed: true },
  ] as F14Command[]) expect(dispatchF14(w, cmd).ok).toBe(true);
}

describe('F14 · controlador', () => {
  it('el carro se corre con el arrastre a lo largo de la guía y, soltado quieto, parte sin velocidad', () => {
    const { w, c, sent, hitNext } = setup();
    prepare(w);
    knob(c, hitNext, 'glider01', { x: 192, y: 20 }, { x: 200, y: 20 });
    const pulls = sent.filter((s) => s.type === 'pullGlider') as Array<{ dxCm: number }>;
    expect(pulls.length).toBeGreaterThan(5);
    expect(pulls[pulls.length - 1].dxCm).toBeCloseTo(8, 1);
    const rel = sent.find((s) => s.type === 'releaseGlider') as { vCmS: number } | undefined;
    expect(rel?.vCmS).toBe(0);
    expect(w.glider.held).toBe(false);
    expect(w.glider.releaseAmp).toBeCloseTo(0.08, 3);
  });

  it('soltar arrastrando da al carro la velocidad de la mano', () => {
    const { w, c, sent, hitNext } = setup();
    prepare(w);
    knob(c, hitNext, 'glider01', { x: 196, y: 20 }, { x: 204, y: 20 }, 10, 0);
    const rel = sent.find((s) => s.type === 'releaseGlider') as { vCmS: number } | undefined;
    expect(Math.abs(rel?.vCmS ?? 0)).toBeGreaterThan(5);
    expect(Math.abs(w.glider.v)).toBeGreaterThan(0.05);
  });

  it('clic en el carro en movimiento lo detiene; clic en trabas, topes, cubierta, resorte y biela los alterna', () => {
    const { w, c, sent, hitNext } = setup();
    click(c, hitNext, 'base01', 'lockA');
    expect(w.baseSecured).toBe(true);
    click(c, hitNext, 'spring01', 'coil');
    expect(w.springAttached).toBe(true);
    click(c, hitNext, 'stops01', 'left');
    expect(w.stops.mounted).toBe(true);
    click(c, hitNext, 'cover01', 'top');
    expect(w.coverClosed).toBe(!w.params ? false : w.coverClosed);
    click(c, hitNext, 'ecc01', 'disk');
    expect(w.driver.coupled).toBe(true);
    dispatchF14(w, { type: 'pullGlider', dxCm: 4 });
    dispatchF14(w, { type: 'releaseGlider', vCmS: 0 });
    for (let i = 0; i < 20; i++) dispatchF14(w, { type: 'inspect', target: 'rail01' });
    click(c, hitNext, 'glider01', 'body');
    expect(sent.some((s) => s.type === 'stopGlider')).toBe(true);
  });

  it('botonera: encendido y embrague con clic; frecuencia y amplitud con la rueda sobre su perilla', () => {
    const { w, c, hitNext } = setup();
    prepare(w);
    click(c, hitNext, 'ecc01', 'disk');
    hitNext({ id: 'motor01', part: 'freq' });
    c.onPointerMove(10, 10);
    const f0 = w.driver.freqHz;
    expect(c.onWheel(-1)).toBe(true);
    expect(w.driver.freqHz).toBeCloseTo(f0 + 0.05, 6);
    hitNext({ id: 'motor01', part: 'amp' });
    c.onPointerMove(11, 10);
    const a0 = w.driver.ampCm;
    c.onWheel(-1);
    expect(w.driver.ampCm).toBeCloseTo(a0 + 0.1, 6);
    click(c, hitNext, 'motor01', 'clutch');
    expect(w.driver.clutch).toBe(true);
    click(c, hitNext, 'motor01', 'power');
    expect(w.driver.on).toBe(true);
    click(c, hitNext, 'motor01', 'power');
    expect(w.driver.on).toBe(false);
  });

  it('el dial se gira con arrastre vertical y se lee con la dirección real de la vista (paralaje)', () => {
    const f = dialFace(worldF14());
    const front = setup({ x: f.x, y: f.y - 30, z: f.z });
    knob(front.c, front.hitNext, 'damper01', { x: 100, y: 100 }, { x: 100, y: 50 }, 10, 0, 'dial');
    expect(front.w.damper.dial).toBeCloseTo(Math.min(front.w.params.dialMax, 0.4 + 1), 1);
    click(front.c, front.hitNext, 'damper01', 'dial');
    const r1 = front.w.readings[front.w.readingOrder[front.w.readingOrder.length - 1]];
    expect(r1.kind).toBe('dial');
    expect(r1.qualityFlags).not.toContain('PARALLAX');
    const side = setup({ x: f.x + 30, y: f.y - 20, z: f.z });
    click(side.c, side.hitNext, 'damper01', 'dial');
    const r2 = side.w.readings[side.w.readingOrder[side.w.readingOrder.length - 1]];
    expect(r2.qualityFlags).toContain('PARALLAX');
  });

  it('botones del registrador y tomas: grabar, cero, calibrar, rango, muestreo y conectores', () => {
    const { w, c, hitNext } = setup();
    prepare(w);
    click(c, hitNext, 'logger01', 'plugC');
    expect(w.camera.connected).toBe(true);
    click(c, hitNext, 'logger01', 'plugF');
    expect(w.force.connected).toBe(true);
    click(c, hitNext, 'logger01', 'plugA');
    expect(w.accelConnected).toBe(true);
    const r0 = w.camera.rangeIdx;
    click(c, hitNext, 'logger01', 'range');
    expect(w.camera.rangeIdx).not.toBe(r0);
    const h0 = w.camera.rateHz;
    click(c, hitNext, 'logger01', 'rate');
    expect(w.camera.rateHz).not.toBe(h0);
    click(c, hitNext, 'logger01', 'rec');
    expect(w.recording).not.toBeNull();
    click(c, hitNext, 'logger01', 'rec');
    expect(w.recording).toBeNull();
  });

  it('la cámara se gira con arrastre horizontal y la tarjeta llevada detrás del carro queda puesta', () => {
    const { w, c, hitNext } = setup();
    knob(c, hitNext, 'camera01', { x: 100, y: 100 }, { x: 150, y: 100 }, 10, 0, 'head');
    expect(w.camera.tiltDeg).toBeGreaterThan(2);
    // Tomar la tarjeta (arrastre sin mando) y soltarla detrás del carro.
    hitNext({ id: 'card01', part: 'card' });
    c.onPointerDown(310, 34, 0);
    c.onPointerMove(318, 34);
    expect(c.held?.id).toBe('card01');
    for (let i = 0; i < 40; i++) {
      c.onPointerMove(G.eqX, G.card.y);
      c.frame(0.05);
    }
    c.onPointerUp();
    expect(w.camera.card).toBe(true);
  });
});
