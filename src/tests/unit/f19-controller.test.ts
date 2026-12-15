/**
 * F19 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la mesada en cm (x–y).
 */
import { describe, expect, it } from 'vitest';
import { F19Controller, type PickHitF, type ViewAdapterF } from '../../engine/f19/controller';
import type { F19Host } from '../../engine/f19/host';
import type { F19Lab3D } from '../../engine/f19/F19Lab3D';
import type { F19Command } from '../../simulation/f19-world/commands';
import { dispatchF19 } from '../../simulation/f19-world/world';
import { GEOF19, holeX, pointXY, tipPlace } from '../../simulation/f19-world/geometry';
import { worldF19 } from '../helpersF19';

const G = GEOF19;

function setup(cam = { x: 140, y: -200, z: 30 }) {
  const w = worldF19({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF19(w, { type: 'equipPpe', item, on: true });
  dispatchF19(w, { type: 'startWork' });
  dispatchF19(w, { type: 'secureBoard', on: true });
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
    solidPush: (_id, _cur, x, y) => ({ x, y }),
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

const R = G.board.rows;

describe('F19 · controlador', () => {
  it('arrastrar la punta + de la fuente a un agujero la enchufa ahí; soltarla lejos la desenchufa', () => {
    const { w, c, sent, hitNext } = setup();
    const p = tipPlace(w, 'psP');
    drag(c, hitNext, 'leads', 'tip:psP', p, { x: holeX(3), y: R['+'] });
    expect(sent.at(-1)).toEqual({ type: 'plug', tip: 'psP', at: '+3' });
    expect(w.tips.psP).toBe('+3');
    drag(c, hitNext, 'leads', 'tip:psP', { x: holeX(3), y: R['+'] }, { x: 150, y: 50 });
    expect(sent.at(-1)).toEqual({ type: 'plug', tip: 'psP', at: null });
    expect(w.tips.psP).toBeNull();
  });

  it('una punta va a un borne del patrón y a la pinza de prueba de un componente', () => {
    const { w, c, hitNext } = setup();
    const ref = pointXY('REF+')!;
    drag(c, hitNext, 'leads', 'tip:m1R', tipPlace(w, 'm1R'), { x: ref.x + 0.5, y: ref.y });
    expect(w.tips.m1R).toBe('REF+');
    const sock = pointXY('X:r50:a')!;
    drag(c, hitNext, 'leads', 'tip:m1K', tipPlace(w, 'm1K'), { x: sock.x, y: sock.y + 0.5 });
    expect(w.tips.m1K).toBe('X:r50:a');
  });

  it('arrastrar un resistor de la bandeja a la protoboard lo inserta con las patas a cuatro columnas', () => {
    const { w, c, sent, hitNext } = setup();
    drag(c, hitNext, 'r100', 'body', { x: G.tray.slots.r100, y: G.tray.y }, { x: holeX(10), y: R.e });
    expect(sent.at(-1)).toEqual({ type: 'insert', comp: 'r100', a: 'e8', b: 'e12' });
    expect(w.comps.r100.at).toEqual({ a: 'e8', b: 'e12' });
    // De vuelta: soltarlo fuera de la protoboard lo devuelve a su pinza.
    drag(c, hitNext, 'r100', 'body', { x: holeX(10), y: R.e }, { x: 170, y: 45 });
    expect(sent.at(-1)).toEqual({ type: 'remove', comp: 'r100' });
    expect(w.comps.r100.at).toBeNull();
  });

  it('la pinza del termopar se lleva al cuerpo de un componente insertado', () => {
    const { w, c, hitNext } = setup();
    dispatchF19(w, { type: 'thermoPower', on: true });
    dispatchF19(w, { type: 'insert', comp: 'r100', a: 'e8', b: 'e12' });
    drag(c, hitNext, 'thermo01', 'clip', { x: G.thermo.park[0], y: G.thermo.park[1] }, { x: holeX(10), y: R.e });
    expect(w.thermo.clip).toBe('r100');
    expect(w.thermo.spot).toBe('body');
  });

  it('perillas: arrastre vertical sube la tensión y el límite; rueda los ajusta de a pasos', () => {
    const { w, c, hitNext } = setup();
    hitNext({ id: 'ps01', part: 'knobV' });
    c.onPointerDown(100, 100, 0);
    for (let i = 1; i <= 10; i++) c.onPointerMove(100, 100 - i * 10);
    c.onPointerUp();
    expect(w.supply.vSet).toBeGreaterThan(1.5);
    hitNext({ id: 'ps01', part: 'knobV' });
    c.onPointerMove(100, 100);
    const v0 = w.supply.vSet;
    c.onWheel(-1);
    expect(w.supply.vSet).toBeCloseTo(v0 + 0.1, 6);
    const i0 = w.supply.iLim;
    hitNext({ id: 'ps01', part: 'knobI' });
    c.onPointerMove(101, 100);
    c.onWheel(-1);
    expect(w.supply.iLim).toBeCloseTo(i0 + 0.01, 6);
  });

  it('selector del multímetro: arrastre horizontal recorre las posiciones; clic avanza una', () => {
    const { w, c, sent, hitNext } = setup();
    const d0 = w.meters.m1.dial;
    hitNext({ id: 'mm1', part: 'dial' });
    c.onPointerDown(100, 100, 0);
    for (let i = 1; i <= 4; i++) c.onPointerMove(100 + i * 15, 100);
    c.onPointerUp();
    expect(sent.some((x) => x.type === 'setDial')).toBe(true);
    expect(w.meters.m1.dial).not.toBe(d0);
    const d1 = w.meters.m1.dial;
    click(c, hitNext, 'mm1', 'dial');
    expect(w.meters.m1.dial).not.toBe(d1);
  });

  it('clics: traba, salida, REL, velocidad, lectura; teclas O, + y V', () => {
    const { w, c, sent, hitNext } = setup();
    click(c, hitNext, 'board01', 'lockL');
    expect(w.board.secured).toBe(false);
    click(c, hitNext, 'board01', 'lockR');
    expect(w.board.secured).toBe(true);
    click(c, hitNext, 'ps01', 'out');
    expect(w.supply.out).toBe(true);
    expect(c.onKeyDown('o', false)).toBe(true);
    expect(w.supply.out).toBe(false);
    const v0 = w.supply.vSet;
    c.onKeyDown('+', true);
    expect(w.supply.vSet).toBeCloseTo(v0 + 1, 6);
    click(c, hitNext, 'mm1', 'rate');
    expect(w.meters.m1.rate).toBe('slow');
    dispatchF19(w, { type: 'setDial', meter: 'm1', pos: 'V20' });
    c.onKeyDown('v', false);
    expect(sent.at(-1)).toEqual({ type: 'readMeter', meter: 'm1' });
  });

  it('lo que se lleva no sale del alcance de la mesada (x −8…631 cm, y 3…61 cm)', () => {
    const { w, c, hitNext } = setup();
    hitNext({ id: 'leads', part: 'tip:psN' });
    const p = tipPlace(w, 'psN');
    c.onPointerDown(p.x, p.y, 0);
    for (let i = 1; i <= 20; i++) {
      c.onPointerMove(p.x - i * 60, p.y - i * 40);
      c.frame(0.03);
      const k = c.carry!;
      expect(k.x).toBeGreaterThanOrEqual(-8);
      expect(k.y).toBeGreaterThanOrEqual(3);
      expect(k.x).toBeLessThanOrEqual(631);
    }
    c.onPointerUp();
    expect(w.tips.psN).toBeNull();
  });
});
