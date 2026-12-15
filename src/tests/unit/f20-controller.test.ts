/**
 * F20 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la mesada en cm (x–y), así un clic en (x, y) de un
 * agujero cae en ese agujero.
 */
import { describe, expect, it } from 'vitest';
import { F20Controller, type PickHitF, type ViewAdapterF } from '../../engine/f20/controller';
import type { F20Host } from '../../engine/f20/host';
import type { F20Lab3D } from '../../engine/f20/F20Lab3D';
import type { F20Command } from '../../simulation/f20-world/commands';
import { dispatchF20 } from '../../simulation/f20-world/world';
import { holeXY } from '../../simulation/f20-world/geometry';
import { objRoom } from '../../engine/f20/layout';
import { worldF20 } from '../helpersF20';

function setup() {
  const w = worldF20({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF20(w, { type: 'equipPpe', item, on: true });
  dispatchF20(w, { type: 'startWork' });
  const sent: F20Command[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F20Command) => (sent.push(c), dispatchF20(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: () => undefined, sound: () => undefined, onLens: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F20Host;
  const lab = { camera: { position: () => ({ x: 140, y: -200, z: 30 }), focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F20Lab3D;
  const c = new F20Controller(host, lab);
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
  const types = () => sent.map((x) => x.type);
  return { w, c, sent, hitNext, types };
}

/** Clic sin arrastre sobre una parte (o, con `at`, sobre un punto de la mesada). */
function click(c: F20Controller, hitNext: (h: PickHitF | null) => void, hit: PickHitF | null, at = { x: 100, y: 100 }) {
  hitNext(hit);
  c.onPointerDown(at.x, at.y, 0);
  c.onPointerUp();
}

describe('F20 · controlador', () => {
  it('la pinza sujeta la placa y el botón de la fuente la enciende', () => {
    const { w, c, hitNext, sent } = setup();
    click(c, hitNext, { id: 'board01', part: 'clamp' });
    expect(w.board.secured).toBe(true);
    click(c, hitNext, { id: 'supply01', part: 'power' });
    expect(sent.at(-1)).toEqual({ type: 'supplyOutput', on: true });
  });

  it('un puente se cablea con dos clics en dos agujeros', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, { id: 'j1', part: 'body' });
    expect(c.wiring?.id).toBe('j1');
    click(c, hitNext, null, holeXY('P5'));
    click(c, hitNext, null, holeXY('a5'));
    expect(w.parts.j1.a.hole).toBe('P5');
    expect(w.parts.j1.b.hole).toBe('a5');
    expect(c.wiring).toBeNull();
  });

  it('una punta del multímetro va al agujero o a la pata de una pieza', () => {
    const { w, c, hitNext } = setup();
    dispatchF20(w, { type: 'meterMode', mode: 'OHM' });
    click(c, hitNext, { id: 'meter01', part: 'red' });
    click(c, hitNext, null, holeXY('c30'));
    expect(w.meter.red).toBe('c30');
    click(c, hitNext, { id: 'meter01', part: 'black' });
    click(c, hitNext, { id: 'ra', part: 'legB' });
    expect(w.meter.black).toBe('ra:b');
    click(c, hitNext, { id: 'meter01', part: 'red' });
    expect(w.meter.red).toBeNull();
  });

  it('los bornes de la fuente se llevan a los buses', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, { id: 'supply01', part: 'posLead' });
    click(c, hitNext, null, holeXY('P1'));
    expect(w.supply.pos).toBe('P1');
  });

  it('arrastrar la perilla V hacia arriba sube la tensión de a pasos', () => {
    const { w, c, hitNext } = setup();
    const v0 = w.supply.setV;
    hitNext({ id: 'supply01', part: 'vKnob' });
    c.onPointerDown(200, 200, 0);
    for (let i = 1; i <= 10; i++) c.onPointerMove(200, 200 - 10 * i);
    c.onPointerUp();
    expect(w.supply.setV).toBeGreaterThan(v0 + 1.5);
  });

  it('un resistor arrastrado de la bandeja a la placa entra con sus patas en los agujeros bajo el puntero', () => {
    const { w, c, hitNext } = setup();
    dispatchF20(w, { type: 'secureBoard', on: true });
    const from = objRoom(w, 'ra');
    const to = holeXY('b10');
    hitNext({ id: 'ra', part: 'body' });
    c.onPointerDown(from.x, from.y, 0);
    hitNext(null);
    for (let i = 1; i <= 20; i++) {
      c.onPointerMove(from.x + ((to.x - from.x) * i) / 20, from.y + ((to.y - from.y) * i) / 20);
      c.frame(0.03);
    }
    for (let i = 0; i < 20; i++) c.frame(0.03);
    c.onPointerUp();
    expect(w.parts.ra.a.hole).toBe('b10');
    expect(w.parts.ra.b.hole).toBe('b14');
    // Un clic en una pata la levanta; otro la vuelve a empujar.
    click(c, hitNext, { id: 'ra', part: 'legA' });
    expect(w.parts.ra.a.seated).toBe(false);
    click(c, hitNext, { id: 'ra', part: 'legA' });
    expect(w.parts.ra.a.seated).toBe(true);
  });

  it('los botones del sensor: cero, muestreo y lectura', () => {
    const { w, c, hitNext, types } = setup();
    click(c, hitNext, { id: 'cs1', part: 'zero' });
    expect(w.sensors.cs1.zeroed).toBe(true);
    const hz = w.sensors.cs1.rateHz;
    click(c, hitNext, { id: 'cs1', part: 'rate' });
    expect(w.sensors.cs1.rateHz).not.toBe(hz);
    click(c, hitNext, { id: 'cs1', part: 'display' });
    expect(types()).toContain('readSensor');
  });
});
