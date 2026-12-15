/**
 * F19 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la sala en cm (en la mesada, x–y; en el plano vertical
 * de la cuerda, x–z).
 */
import { describe, expect, it } from 'vitest';
import { F19Controller, type PickHitF, type ViewAdapterF } from '../../engine/f19/controller';
import type { F19Host } from '../../engine/f19/host';
import type { F19Lab3D } from '../../engine/f19/F19Lab3D';
import type { F19Command } from '../../simulation/f19-world/commands';
import { dispatchF19, stringMovingF19 } from '../../simulation/f19-world/world';
import { GEOF19 } from '../../simulation/f19-world/geometry';
import { worldF19 } from '../helpersF19';

const G = GEOF19;

function setup(cam = { x: 140, y: -200, z: 30 }) {
  const w = worldF19({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF19(w, { type: 'equipPpe', item, on: true });
  dispatchF19(w, { type: 'startWork' });
  const sent: F19Command[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F19Command) => (sent.push(c), dispatchF19(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: () => undefined, sound: () => undefined, onLens: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F19Host;
  const camera = { pos: cam };
  const lab = { camera: { position: () => camera.pos, focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F19Lab3D;
  const c = new F19Controller(host, lab);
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
  return { w, c, sent, hitNext, camera };
}

function click(c: F19Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F19Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20) {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  for (let i = 1; i <= steps; i++) {
    c.frame(0.03);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  for (let i = 0; i < 10; i++) c.frame(0.03);
  c.onPointerUp();
}

const tense = (w: ReturnType<typeof setup>['w']) => {
  for (const cmd of [{ type: 'secureSupport', on: true }, { type: 'setTension', n: 20 }] as F19Command[]) expect(dispatchF19(w, cmd).ok).toBe(true);
};

describe('F19 · controlador', () => {
  it('arrastrar la cuerda hacia arriba la puntea en ese punto con la altura de la mano', () => {
    const { w, c, sent, hitNext } = setup();
    tense(w);
    // El puntero (x, z) de la sala: la mano sube 8 cm (la cuerda, 20 mm), a 50 cm del excitador.
    drag(c, hitNext, 'string01', 'wire', { x: G.x0 + 50, y: G.axisZ }, { x: G.x0 + 50, y: G.axisZ + 8 });
    const p = sent.find((s) => s.type === 'pluckString') as { xCm: number; mm: number } | undefined;
    expect(p?.xCm).toBeCloseTo(50, 1);
    expect(p?.mm).toBeCloseTo(20, 1);
    expect(stringMovingF19(w)).toBe(true);
    // Un clic sobre la cuerda que vibra la calla.
    click(c, hitNext, 'string01', 'wire');
    expect(sent[sent.length - 1].type).toBe('muteString');
  });

  it('la perilla del tensor sube la tensión con el arrastre vertical y con la rueda', () => {
    const { w, c, hitNext } = setup();
    dispatchF19(w, { type: 'secureSupport', on: true });
    drag(c, hitNext, 'support01', 'knob', { x: 266, y: 300 }, { x: 266, y: 200 });
    expect(w.string.tension).toBeCloseTo(10, 1);
    c.hovered = 'support01';
    c.hoveredPart = 'knob';
    expect(c.onWheel(-1)).toBe(true);
    expect(w.string.tension).toBeCloseTo(10.5, 1);
  });

  it('el carro del sensor se arrastra por el riel y la regla se lee con la dirección real de la vista', () => {
    const { w, c, hitNext, camera } = setup();
    const x0 = w.sensors.s1.xCm;
    drag(c, hitNext, 'sens1', 'carriage', { x: G.x0 + x0, y: 24 }, { x: G.x0 + x0 - 20, y: 24 });
    expect(w.sensors.s1.xCm).toBeCloseTo(x0 - 20, 1);
    // De frente: sin paralaje. De costado: la lectura queda marcada.
    camera.pos = { x: G.x0 + w.sensors.s1.xCm, y: -200, z: 30 };
    const a = c.readRuler('s1');
    expect(w.readings[a.id!].qualityFlags).not.toContain('PARALLAX');
    camera.pos = { x: G.x0 + w.sensors.s1.xCm + 150, y: -120, z: 30 };
    const b = c.readRuler('s1');
    expect(w.readings[b.id!].qualityFlags).toContain('PARALLAX');
  });

  it('el bloque patrón llevado en la mano se acopla al asiento bajo el sensor', () => {
    const { w, c, sent, hitNext } = setup();
    dispatchF19(w, { type: 'moveSensor', id: 's1', xCm: 12 });
    const from = { x: G.gauge.asideX + 2, y: G.gauge.asideY + 3 };
    hitNext({ id: 'gauge01', part: 'block' });
    c.onPointerDown(from.x, from.y, 0);
    c.onPointerMove(from.x + 10, from.y);
    expect(c.held?.id).toBe('gauge01');
    c.onPointerMove(G.x0 + 12, G.axisY);
    for (let i = 0; i < 80; i++) c.frame(0.03);
    expect(c.dockTarget).toBe('seat0');
    c.onPointerUp();
    expect(sent.filter((s) => s.type === 'placeGauge')).toContainEqual({ type: 'placeGauge', on: true, seat: 0 });
    expect(w.gaugeIn).toBe(true);
    click(c, hitNext, 'sens1', 'head');
    expect(sent[sent.length - 1]).toEqual({ type: 'calibrateSensor', id: 's1' });
  });

  it('botones: palanca, generador, registrador, clic del tubo y diapasones', () => {
    const { w, c, sent, hitNext } = setup();
    tense(w);
    click(c, hitNext, 'exciter01', 'lever');
    expect(sent[sent.length - 1].type).toBe('flickExciter');
    dispatchF19(w, { type: 'muteString' });
    click(c, hitNext, 'generator01', 'power');
    expect(w.exciter.on).toBe(true);
    click(c, hitNext, 'generator01', 'power');
    expect(w.exciter.on).toBe(false);
    click(c, hitNext, 'logger01', 'trig');
    expect(w.logger.trigger).toBe(true);
    click(c, hitNext, 'logger01', 'trig');
    click(c, hitNext, 'logger01', 'rate');
    expect(w.logger.rateHz).toBe(4000);
    click(c, hitNext, 'logger01', 'plugM1');
    expect(w.mics.mic1.connected).toBe(true);
    click(c, hitNext, 'speaker01', 'box');
    expect(sent[sent.length - 1].type).toBe('firePulse');
    click(c, hitNext, 'fork1', 'prongs');
    expect(sent[sent.length - 1]).toMatchObject({ type: 'strikeFork', id: 'fork1' });
    click(c, hitNext, 'fork1', 'prongs');
    expect(sent[sent.length - 1]).toMatchObject({ type: 'dampFork', id: 'fork1' });
  });
});
