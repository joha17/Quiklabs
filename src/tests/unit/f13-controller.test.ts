/**
 * F13 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la sala en cm (en la mesada, x–y; en el plano vertical
 * del resorte o del péndulo, x–z).
 */
import { describe, expect, it } from 'vitest';
import { F13Controller, type PickHitF, type ViewAdapterF } from '../../engine/f13/controller';
import type { F13Host } from '../../engine/f13/host';
import type { F13Lab3D } from '../../engine/f13/F13Lab3D';
import type { F13Command } from '../../simulation/f13-world/commands';
import { dispatchF13, xEqF13 } from '../../simulation/f13-world/world';
import { GEOF13 } from '../../simulation/f13-world/geometry';
import { eyePoint } from '../../engine/f13/layout';
import { worldF13 } from '../helpersF13';

function setup(cam = { x: 0, y: -200, z: 30 }) {
  const w = worldF13({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF13(w, { type: 'equipPpe', item, on: true });
  dispatchF13(w, { type: 'startWork' });
  const sent: F13Command[] = [];
  const notes: string[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F13Command) => (sent.push(c), dispatchF13(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: (_l: string, k: string) => void notes.push(k), sound: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F13Host;
  const camera = { pos: cam };
  const lab = { camera: { position: () => camera.pos, focusObject: () => undefined, target: () => ({ x: 0, y: 0, z: 0 }) }, eyeOffsetCm: 0 } as unknown as F13Lab3D;
  const c = new F13Controller(host, lab);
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

const G = GEOF13;

function click(c: F13Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

/** Arrastre de un mando: baja (o sube) el puntero en pasos de `dt` s; `hold` s quieto antes de soltar. */
function knob(c: F13Controller, hitNext: (h: PickHitF | null) => void, id: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20, hold = 0.3, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  for (let i = 1; i <= steps; i++) {
    c.frame(0.03);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  for (let t = 0; t < hold; t += 0.03) c.frame(0.03);
  c.onPointerUp();
}

function prepareSpring(w: ReturnType<typeof setup>['w']) {
  for (const cmd of [
    { type: 'secureBase', stand: 'spring', on: true }, { type: 'hangSpring', on: true }, { type: 'latchHook', on: true }, { type: 'setGuard', pos: 'ring' },
    { type: 'attachHanger', on: true }, { type: 'addDisk', offsetCm: 0 }, { type: 'addDisk', offsetCm: 0 },
  ] as F13Command[]) expect(dispatchF13(w, cmd).ok).toBe(true);
}

describe('F13 · controlador', () => {
  it('el portamasas baja con el arrastre y, soltado quieto, parte sin velocidad', () => {
    const { w, c, sent, hitNext } = setup();
    prepareSpring(w);
    knob(c, hitNext, 'hanger01', { x: 140, y: 100 }, { x: 150, y: 96 });
    const pulls = sent.filter((s) => s.type === 'pullMass');
    expect(pulls.length).toBeGreaterThan(5);
    const rel = sent.find((s) => s.type === 'releaseMass') as { vCmS: number } | undefined;
    expect(rel?.vCmS).toBe(0);
    expect(w.spring.held).toBe(false);
    expect(w.spring.releaseAmp * 100).toBeCloseTo(4, 1);
    expect(w.evidence['err:E03'] ?? 0).toBe(0);
  });

  it('soltar arrastrando es un empujón (F13-E03)', () => {
    const { w, c, sent, hitNext } = setup();
    prepareSpring(w);
    knob(c, hitNext, 'hanger01', { x: 140, y: 100 }, { x: 150, y: 96 }, 8, 0);
    const rel = sent.find((s) => s.type === 'releaseMass') as { vCmS: number } | undefined;
    expect(Math.abs(rel?.vCmS ?? 0)).toBeGreaterThan(3);
    expect(w.evidence['err:E03'] ?? 0).toBeGreaterThan(0);
  });

  it('el balín se separa por su arco en el plano y se suelta quieto; fuera del círculo del hilo queda cónico', () => {
    const { w, c, sent, hitNext } = setup();
    const r = w.pendulum.L * 100;
    const at = (deg: number, k = 1) => ({ x: G.pivot.x + k * r * Math.sin((deg * Math.PI) / 180), y: G.pivot.z - k * r * Math.cos((deg * Math.PI) / 180) });
    knob(c, hitNext, 'bob01', at(0), at(30));
    expect((w.pendulum.releaseTheta * 180) / Math.PI).toBeCloseTo(30, 0);
    expect(w.pendulum.releaseOmega).toBe(0);
    expect(w.pendulum.releasePhi).toBe(0);
    dispatchF13(w, { type: 'stopBob' });
    sent.length = 0;
    knob(c, hitNext, 'bob01', at(0), at(10, 1.12));
    const last = [...sent].reverse().find((s) => s.type === 'pullBob') as { lateralDeg: number };
    expect(Math.abs(last.lateralDeg)).toBeGreaterThan(1);
    expect(Math.abs(w.pendulum.releasePhi)).toBeGreaterThan(0.01);
  });

  it('la protección se lleva en la mano: sobre el detector queda en anillo; en la mesada queda fuera', () => {
    const { w, c, hitNext } = setup();
    expect(w.sensor.guard).toBe('off');
    hitNext({ id: 'guard01', part: 'ring' });
    c.onPointerDown(G.guard.offX, G.guard.offY, 0);
    c.onPointerMove(G.guard.offX, G.guard.offY + 10);
    expect(c.held?.id).toBe('guard01');
    hitNext(null);
    for (let i = 0; i < 60; i++) {
      c.onPointerMove(G.axisX, G.axisY);
      c.frame(0.05);
    }
    expect(c.dockTarget).toBe('sensor01');
    c.onPointerUp();
    expect(w.sensor.guard).toBe('ring');
    expect(w.objects.guard01.support).toBe('bench');
  });

  it('los clics ejecutan pestillo, bases, registro, balanza y placa', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, 'spring01');
    expect(w.spring.onHook).toBe(true);
    click(c, hitNext, 'stand01', 'hook');
    expect(w.spring.latched).toBe(true);
    click(c, hitNext, 'stand01', 'base');
    expect(w.secured.spring).toBe(true);
    click(c, hitNext, 'pstand01', 'base');
    expect(w.secured.pendulum).toBe(true);
    click(c, hitNext, 'logger01', 'plugS');
    expect(w.sensor.connected).toBe(true);
    click(c, hitNext, 'logger01', 'rec');
    expect(w.recording).not.toBeNull();
    click(c, hitNext, 'logger01', 'rec');
    expect(w.recording).toBeNull();
    click(c, hitNext, 'balance01', 'tare');
    expect(w.balance.tared).toBe(true);
    click(c, hitNext, 'ref01');
    expect(w.reference).toBe('near');
  });

  it('la regla leída de frente no tiene paralaje; desde arriba sí (dirección real de la cámara)', () => {
    const { w, c, camera } = setup();
    const e = eyePoint(w, 'scaleTop');
    camera.pos = { x: e.x, y: -60, z: e.z };
    const a = c.readScale('top');
    expect(w.readings[a.id!].qualityFlags).not.toContain('PARALLAX');
    camera.pos = { x: e.x, y: -60, z: e.z + 40 };
    const b = c.readScale('top');
    expect(w.readings[b.id!].qualityFlags).toContain('PARALLAX');
    // Desde arriba la visual corta la regla (que está detrás) más abajo: la lectura (cm bajo el pivote) crece.
    expect(w.readings[b.id!].value).toBeGreaterThan(w.readings[a.id!].value);
    const p = eyePoint(w, 'protractor01');
    camera.pos = { x: p.x, y: -60, z: p.z };
    expect(w.readings[c.readAngle().id!].qualityFlags).not.toContain('PARALLAX');
    camera.pos = { x: p.x + 50, y: -60, z: p.z };
    expect(w.readings[c.readAngle().id!].qualityFlags).toContain('PARALLAX');
  });

  it('la rueda sube el gato, la fotopuerta y alarga el hilo; el dominio pone los topes', () => {
    const { w, c, hitNext } = setup();
    hitNext({ id: 'jack01', part: 'body' });
    c.onPointerMove(10, 10);
    for (let i = 0; i < 4; i++) c.onWheel(-100);
    expect(w.sensor.jackCm).toBeCloseTo(2, 5);
    hitNext({ id: 'gate01', part: 'bar' });
    c.onPointerMove(11, 11);
    const z0 = w.gate.z;
    c.onWheel(100);
    expect(w.gate.z).toBeCloseTo(z0 - 0.5, 5);
    hitNext({ id: 'pivot01', part: 'block' });
    c.onPointerMove(12, 12);
    const L0 = w.pendulum.L;
    c.onWheel(-100);
    expect(w.pendulum.L).toBeCloseTo(L0 + 0.005, 6);
    void xEqF13;
  });
});
