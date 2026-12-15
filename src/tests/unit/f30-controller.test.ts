/**
 * F30 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la mesada en cm (x a lo largo del carril, y a lo ancho).
 */
import { describe, expect, it } from 'vitest';
import { F30Controller, type PickHitF, type ViewAdapterF } from '../../engine/f30/controller';
import type { F30Host } from '../../engine/f30/host';
import type { F30Lab3D } from '../../engine/f30/F30Lab3D';
import type { F30Command } from '../../simulation/f30-world/commands';
import { dispatchF30 } from '../../simulation/f30-world/world';
import { GEOF30 } from '../../simulation/f30-world/geometry';
import { worldF30 } from '../helpersF30';

const G = GEOF30;

function setup() {
  const w = worldF30({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF30(w, { type: 'equipPpe', item, on: true });
  dispatchF30(w, { type: 'startWork' });
  const sent: F30Command[] = [];
  const lenses: string[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F30Command) => (sent.push(c), dispatchF30(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: () => undefined, sound: () => undefined, onLens: (l: string) => lenses.push(l),
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id, onHeldChange: () => undefined,
  } as unknown as F30Host;
  const lab = { camera: { position: () => ({ x: 0, y: -200, z: 30 }), focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F30Lab3D;
  const c = new F30Controller(host, lab);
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
  return { w, c, sent, lenses, hitNext };
}

function click(c: F30Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F30Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20, dt = 0.03) {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  for (let i = 1; i <= steps; i++) {
    c.frame(dt);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  for (let i = 0; i < 10; i++) c.frame(dt);
  c.onPointerUp();
}

describe('F30 · controlador', () => {
  it('llave, obturador y torreta del láser con un clic; el cuerpo lee el certificado', () => {
    const { w, c, sent, lenses, hitNext } = setup();
    click(c, hitNext, 'laser01', 'key');
    expect(w.source.on).toBe(true);
    click(c, hitNext, 'laser01', 'shutter');
    expect(w.source.shutterOpen).toBe(true);
    click(c, hitNext, 'laser01', 'turret');
    expect(w.source.module).toBe('green');
    click(c, hitNext, 'laser01', 'body');
    expect(sent[sent.length - 1].type).toBe('readWavelength');
    expect(lenses).toContain('laser01');
  });

  it('el arrastre horizontal de un tornillo lo gira y corre el haz', () => {
    const { w, c, sent, hitNext } = setup();
    const off0 = w.source.offsetMm;
    drag(c, hitNext, 'laser01', 'lateralScrew', { x: 40, y: 24 }, { x: 90, y: 24 });
    const turns = sent.filter((s) => s.type === 'turnScrew').reduce((a, s) => a + (s as { delta: number }).delta, 0);
    expect(turns).toBeCloseTo(1, 1);
    expect(w.source.offsetMm).not.toBeCloseTo(off0, 3);
  });

  it('el tambor del micrómetro abre la rendija con el arrastre vertical y con la rueda', () => {
    const { w, c, hitNext } = setup();
    dispatchF30(w, { type: 'insertModule', id: 'single01' });
    const a0 = w.single.widthMm;
    drag(c, hitNext, 'single01', 'drum', { x: 62, y: 300 }, { x: 62, y: 250 });
    expect(w.single.widthMm).toBeCloseTo(a0 + 0.05, 3);
    c.hovered = 'single01';
    c.hoveredPart = 'drum';
    expect(c.onWheel(-1)).toBe(true);
    expect(w.single.widthMm).toBeCloseTo(a0 + 0.055, 3);
  });

  it('el carro de la pantalla solo se arrastra destrabado y despacio no golpea', () => {
    const { w, c, sent, hitNext } = setup();
    const d0 = w.screen.dCm;
    drag(c, hitNext, 'screen01', 'carriage', { x: 262, y: 30 }, { x: 222, y: 30 });
    expect(w.screen.dCm).toBe(d0);
    click(c, hitNext, 'screen01', 'lock');
    expect(w.screen.locked).toBe(false);
    drag(c, hitNext, 'screen01', 'carriage', { x: 262, y: 30 }, { x: 222, y: 30 }, 80, 0.05);
    expect(w.screen.dCm).toBeCloseTo(d0 - 40, 0);
    const moves = sent.filter((s) => s.type === 'moveScreen') as Array<{ speedCmS: number }>;
    expect(moves.length).toBeGreaterThan(5);
    expect(Math.max(...moves.map((m) => m.speedCmS))).toBeLessThan(w.params.screen.impactCmS);
    expect(w.evidence['err:E17'] ?? 0).toBe(0);
  });

  it('la platina se mueve con el arrastre; los botones del fotómetro dan sus comandos', () => {
    const { w, c, sent, hitNext } = setup();
    drag(c, hitNext, 'screen01', 'stage', { x: 268, y: 30 }, { x: 268, y: 37 });
    expect(w.det.yMm).toBeCloseTo(w.params.stage.rangeMm, 1);
    c.hovered = 'screen01';
    c.hoveredPart = 'stage';
    c.onWheel(1);
    expect(w.det.yMm).toBeCloseTo(w.params.stage.rangeMm - 0.5, 2);
    click(c, hitNext, 'meter01', 'plug');
    expect(w.det.connected).toBe(true);
    click(c, hitNext, 'meter01', 'power');
    expect(w.meter.on).toBe(true);
    click(c, hitNext, 'meter01', 'gainUp');
    expect(w.meter.gainIdx).toBe(1);
    click(c, hitNext, 'meter01', 'zero');
    expect(sent[sent.length - 1].type).toBe('zeroMeter');
    click(c, hitNext, 'meter01', 'step');
    expect(sent[sent.length - 1]).toMatchObject({ type: 'setStep' });
    click(c, hitNext, 'lights01', 'body');
    expect(w.lights.on).toBe(false);
  });

  it('un módulo llevado con el ratón hasta la ranura se inserta; soltado lejos vuelve al estuche', () => {
    const { w, c, sent, hitNext } = setup();
    const from = { x: 470, y: 50 };
    hitNext({ id: 'single01', part: 'body' });
    c.onPointerDown(from.x, from.y, 0);
    c.onPointerMove(from.x - 10, from.y);
    expect(c.held?.id).toBe('single01');
    c.onPointerMove(G.slitX, G.axisY);
    for (let i = 0; i < 80; i++) c.frame(0.03);
    expect(c.dockTarget).toBe('holder01');
    c.onPointerUp();
    expect(sent).toContainEqual({ type: 'insertModule', id: 'single01' });
    expect(w.holder.module).toBe('single');
    // La diapositiva soltada lejos de la ranura vuelve al estuche, sin error de caída.
    hitNext({ id: 'double01', part: 'body' });
    c.onPointerDown(from.x, from.y, 0);
    c.onPointerMove(from.x - 10, from.y);
    c.onPointerMove(300, 50);
    for (let i = 0; i < 40; i++) c.frame(0.03);
    c.onPointerUp();
    expect(w.double.place).toBe('case');
    expect(w.evidence['err:E13'] ?? 0).toBe(0);
  });
});
