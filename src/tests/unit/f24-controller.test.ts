/**
 * F24 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la mesada en cm (x–y).
 */
import { describe, expect, it } from 'vitest';
import { F24Controller, type PickHitF, type ViewAdapterF } from '../../engine/f24/controller';
import type { F24Host } from '../../engine/f24/host';
import type { F24Lab3D } from '../../engine/f24/F24Lab3D';
import type { F24Command } from '../../simulation/f24-world/commands';
import { dispatchF24 } from '../../simulation/f24-world/world';
import { GEOF24 } from '../../simulation/f24-world/geometry';
import { objRoom } from '../../engine/f24/layout';
import { closeGuardF24, openGuardF24, worldF24 } from '../helpersF24';

function setup() {
  const w = worldF24({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF24(w, { type: 'equipPpe', item, on: true });
  dispatchF24(w, { type: 'startWork' });
  const sent: F24Command[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F24Command) => (sent.push(c), dispatchF24(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: () => undefined, sound: () => undefined, onLens: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F24Host;
  const lab = { camera: { position: () => ({ x: 140, y: -200, z: 30 }), focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F24Lab3D;
  const c = new F24Controller(host, lab);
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
function click(c: F24Controller, hitNext: (h: PickHitF | null) => void, hit: PickHitF | null, at = { x: 100, y: 100 }) {
  hitNext(hit);
  c.onPointerDown(at.x, at.y, 0);
  c.onPointerUp();
}

describe('F24 · controlador', () => {
  it('el cárter se cierra, se traba y el pasador sale con clics', () => {
    const { w, c, hitNext } = setup();
    if (w.guard.closed) {
      dispatchF24(w, { type: 'latchGuard', on: false });
      dispatchF24(w, { type: 'setGuard', closed: false });
    }
    click(c, hitNext, { id: 'guard01', part: 'cover' });
    expect(w.guard.closed).toBe(true);
    click(c, hitNext, { id: 'guard01', part: 'latch' });
    expect(w.guard.latched).toBe(true);
    expect(w.pinIn).toBe(true);
    click(c, hitNext, { id: 'pin01' });
    expect(w.pinIn).toBe(false);
  });

  it('arrastrar la manivela hacia arriba la toma y fija la rapidez (100 px = 1 rev/s)', () => {
    const { w, c, hitNext, types } = setup();
    closeGuardF24(() => w, (x) => dispatchF24(w, x));
    dispatchF24(w, { type: 'setPin', on: false });
    hitNext({ id: 'crank01', part: 'handle' });
    c.onPointerDown(100, 300, 0);
    c.onPointerMove(100, 250);
    c.onPointerMove(100, 200);
    c.onPointerUp();
    expect(w.hand.grip).toBe(true);
    expect(w.hand.rps).toBeCloseTo(1, 6);
    expect(types()).toContain('turnCrank');
  });

  it('la rueda sobre la manivela cambia la rapidez de a 0,05 rev/s', () => {
    const { w, c, hitNext } = setup();
    closeGuardF24(() => w, (x) => dispatchF24(w, x));
    dispatchF24(w, { type: 'setPin', on: false });
    dispatchF24(w, { type: 'gripCrank', on: true });
    hitNext({ id: 'crank01', part: 'handle' });
    c.onPointerMove(10, 10);
    expect(c.onWheel(-1)).toBe(true);
    expect(w.hand.rps).toBeCloseTo(0.05, 6);
  });

  it('botones de los instrumentos: encender, leer y el cero del torquímetro con el eje quieto', () => {
    const { w, c, hitNext, sent } = setup();
    click(c, hitNext, { id: 'vm01', part: 'power' });
    expect(w.voltmeter.on).toBe(true);
    click(c, hitNext, { id: 'tacho01' });
    expect(w.tacho.on).toBe(true);
    click(c, hitNext, { id: 'torque01' });
    expect(sent.at(-1)).toEqual({ type: 'zeroTorque' });
    expect(w.torque.zeroed).toBe(true);
    click(c, hitNext, { id: 'scope01', part: 'power' });
    expect(w.scope.on).toBe(true);
  });

  it('la bornera cablea la carga y sus postes ponen las puntas; la caja de carga cambia el selector y el interruptor', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, { id: 'terminals01', part: 'block' });
    expect(w.circuit.loadWired).toBe(true);
    click(c, hitNext, { id: 'terminals01', part: 'postRed' });
    expect(w.voltmeter.leads).toBe(true);
    const i0 = w.circuit.loadIdx;
    click(c, hitNext, { id: 'load01', part: 'knob' });
    expect(w.circuit.loadIdx).toBe((i0 + 1) % w.params.loads.length);
    const cl = w.circuit.clamped;
    click(c, hitNext, { id: 'load01', part: 'clampL' });
    expect(w.circuit.clamped).toBe(!cl);
    click(c, hitNext, { id: 'load01', part: 'switch' });
    expect(w.circuit.loadOn).toBe(true);
  });

  it('un cartucho arrastrado del soporte hasta el rotor se monta (cárter abierto, pasador y escobillas arriba)', () => {
    const { w, c, hitNext } = setup();
    openGuardF24(() => w, (x) => dispatchF24(w, x));
    dispatchF24(w, { type: 'setBrushes', down: false });
    const o = w.objects.cart200;
    hitNext({ id: 'cart200' });
    c.onPointerDown(o.pose.x, o.pose.y, 0);
    c.onPointerMove(o.pose.x + 20, o.pose.y);
    expect(c.held?.id).toBe('cart200');
    const tx = (GEOF24.coil.x0 + GEOF24.coil.x1) / 2;
    c.onPointerMove(tx, GEOF24.axisY);
    for (let i = 0; i < 30; i++) c.frame(0.05);
    hitNext(null);
    c.onPointerUp();
    expect(c.held).toBeNull();
    expect(w.rotor.n).toBe(200);
  });

  it('con el cárter abierto el interbloqueo impide girar la manivela (E31)', () => {
    const { w, c, hitNext } = setup();
    openGuardF24(() => w, (x) => dispatchF24(w, x));
    dispatchF24(w, { type: 'setPin', on: false });
    hitNext({ id: 'crank01', part: 'handle' });
    c.onPointerDown(100, 300, 0);
    c.onPointerMove(100, 200);
    c.onPointerUp();
    expect(w.hand.rps).toBe(0);
    expect(w.evidence['err:E31']).toBeGreaterThan(0);
    expect(Number.isFinite(objRoom(w, 'crank01').x)).toBe(true);
  });
});
