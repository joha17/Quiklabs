/**
 * F23 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la sala en cm (en la mesada, x–y).
 */
import { describe, expect, it } from 'vitest';
import { F23Controller, type PickHitF, type ViewAdapterF } from '../../engine/f23/controller';
import type { F23Host } from '../../engine/f23/host';
import type { F23Lab3D } from '../../engine/f23/F23Lab3D';
import type { F23Command } from '../../simulation/f23-world/commands';
import { cartMovingF23, dispatchF23, runF23For } from '../../simulation/f23-world/world';
import { GEOF23 } from '../../simulation/f23-world/geometry';
import { worldF23 } from '../helpersF23';

const G = GEOF23;

function setup(cam = { x: 140, y: -200, z: 30 }) {
  const w = worldF23({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF23(w, { type: 'equipPpe', item, on: true });
  dispatchF23(w, { type: 'startWork' });
  const sent: F23Command[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F23Command) => (sent.push(c), dispatchF23(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: () => undefined, sound: () => undefined, onLens: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F23Host;
  const camera = { pos: cam };
  const lab = { camera: { position: () => camera.pos, focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F23Lab3D;
  const c = new F23Controller(host, lab);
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

function click(c: F23Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F23Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20) {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  for (let i = 1; i <= steps; i++) {
    c.frame(0.03);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  for (let i = 0; i < 10; i++) c.frame(0.03);
  c.onPointerUp();
}

const run = (w: ReturnType<typeof setup>['w'], sec: number) => runF23For(w, sec);

describe('F23 · controlador', () => {
  it('arrastrar el carro lo lleva con la mano; al soltar sigue rodando y un clic lo detiene', () => {
    const { w, c, sent, hitNext } = setup();
    // Puntero (x, y) = sala; la mano lleva el carro 60 cm a lo largo del carril.
    hitNext({ id: 'cart01', part: 'sled' });
    const x0 = w.cart.xCm;
    c.onPointerDown(x0, G.axisY, 0);
    for (let i = 1; i <= 24; i++) {
      c.onPointerMove(x0 + 2.5 * i, G.axisY);
      run(w, 0.05);
    }
    expect(w.cart.held).toBe(true);
    expect(w.cart.v).toBeGreaterThan(0.25);
    c.onPointerUp();
    expect(sent[sent.length - 1].type).toBe('releaseCart');
    expect(w.cart.held).toBe(false);
    run(w, 0.1);
    expect(cartMovingF23(w)).toBe(true);
    click(c, hitNext, 'cart01', 'sled');
    run(w, 0.5);
    c.frame(0.03);
    expect(w.cart.held).toBe(false);
    run(w, 0.2);
    expect(sent.some((s) => s.type === 'dragCart')).toBe(true);
    expect(Math.abs(w.cart.v)).toBeLessThan(1e-3);
  });

  it('arrastrar una bobina del portabobinas al asiento central la monta con la normal hacia +x', () => {
    const { w, c, sent, hitNext } = setup();
    const home = w.objects.coilA.pose;
    drag(c, hitNext, 'coilA', 'top', { x: home.x, y: home.y }, { x: G.seats.mid.x, y: G.axisY });
    const m = sent.find((s) => s.type === 'mountCoil') as { coil: string; seat: string; reversed: boolean } | undefined;
    expect(m).toEqual({ type: 'mountCoil', coil: 'coilA', seat: 'mid', reversed: false });
    expect(w.coils.coilA.at).toBe('mid');
    // Soltada lejos de un asiento vuelve al portabobinas.
    const h2 = w.objects.coilB.pose;
    drag(c, hitNext, 'coilB', 'top', { x: h2.x, y: h2.y }, { x: 120, y: 50 });
    expect(w.coils.coilB.at).toBe('rack');
    // La maciza no entra en el asiento central.
    const h3 = w.objects.coilC.pose;
    drag(c, hitNext, 'coilC', 'top', { x: h3.x, y: h3.y }, { x: G.seats.end.x, y: G.axisY });
    expect(w.coils.coilC.at).toBe('end');
  });

  it('perilla del asiento, bornes, guarda, imán, registrador, carga y óhmetro con clics', () => {
    const { w, c, sent, hitNext } = setup();
    expect(dispatchF23(w, { type: 'mountCoil', coil: 'coilA', seat: 'mid', reversed: false }).ok).toBe(true);
    click(c, hitNext, 'stand_mid', 'knob');
    expect(w.seats.mid.screwed).toBe(true);
    click(c, hitNext, 'coilA', 'termP');
    click(c, hitNext, 'coilA', 'termN');
    expect(w.probes.red).toMatchObject({ coil: 'coilA', term: 'p' });
    expect(w.probes.black).toMatchObject({ coil: 'coilA', term: 'n' });
    click(c, hitNext, 'coilA', 'termP');
    expect(w.probes.red.coil).toBeNull();
    // Imán: la guarda se pone o se quita con un clic en el estuche; con la guarda sale a la mano y vuelve a la cuna.
    const before = w.magnet.keeper;
    click(c, hitNext, 'rack01', 'case');
    expect(w.magnet.keeper).toBe(!before);
    if (!w.magnet.keeper) click(c, hitNext, 'rack01', 'case');
    expect(w.magnet.keeper).toBe(true);
    click(c, hitNext, 'magnet01', 'body');
    expect(w.magnet.on).toBe('hand');
    click(c, hitNext, 'cart01', 'sled');
    expect(w.magnet.on).toBe('cart');
    click(c, hitNext, 'logger01', 'power');
    expect(w.logger.on).toBe(true);
    click(c, hitNext, 'logger01', 'range');
    click(c, hitNext, 'logger01', 'rate');
    expect(sent.some((s) => s.type === 'setRange')).toBe(true);
    expect(sent.some((s) => s.type === 'setRate')).toBe(true);
    click(c, hitNext, 'load01', 'dial');
    expect(w.load.setting).toBe(10);
    click(c, hitNext, 'load01', 'plug');
    expect(w.load.coil).toBe('coilA');
    click(c, hitNext, 'ohm01', 'null');
    expect(w.ohm.nulled).toBe(true);
  });

  it('con el tornillo flojo, arrastrar la placa corre la bobina; con el tornillo apretado no', () => {
    const { w, c, sent, hitNext } = setup();
    expect(dispatchF23(w, { type: 'mountCoil', coil: 'coilA', seat: 'mid', reversed: false }).ok).toBe(true);
    drag(c, hitNext, 'stand_mid', 'plate', { x: 190, y: 20 }, { x: 196, y: 20 });
    const sl = sent.filter((s) => s.type === 'slideCoil') as Array<{ cm: number }>;
    expect(sl[sl.length - 1].cm).toBeCloseTo(6, 1);
    run(w, 3);
    expect(w.coils.coilA.offsetCm).toBeCloseTo(6, 1);
    dispatchF23(w, { type: 'setScrew', seat: 'mid', on: true });
    const n = sent.length;
    drag(c, hitNext, 'stand_mid', 'plate', { x: 190, y: 20 }, { x: 180, y: 20 });
    expect(sent.slice(n).some((s) => s.type === 'slideCoil')).toBe(false);
  });
});
