/**
 * F16 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la mesada en cm (x–y).
 */
import { describe, expect, it } from 'vitest';
import { F16Controller, type PickHitF, type ViewAdapterF } from '../../engine/f16/controller';
import type { F16Host } from '../../engine/f16/host';
import type { F16Lab3D } from '../../engine/f16/F16Lab3D';
import type { F16Command } from '../../simulation/f16-world/commands';
import { dispatchF16 } from '../../simulation/f16-world/world';
import { GEOF16 } from '../../simulation/f16-world/geometry';
import { worldF16 } from '../helpersF16';

const G = GEOF16;

function setup(cam = { x: 250, y: -200, z: 60 }) {
  const w = worldF16({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF16(w, { type: 'equipPpe', item, on: true });
  dispatchF16(w, { type: 'startWork' });
  const sent: F16Command[] = [];
  const notes: string[] = [];
  const lenses: string[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F16Command) => (sent.push(c), dispatchF16(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: (_l: string, k: string) => notes.push(k), sound: () => undefined,
    onLens: (l: string) => lenses.push(l), onHeldChange: () => undefined,
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F16Host;
  const camera = { pos: cam };
  const lab = { camera: { position: () => camera.pos, focusObject: () => undefined, eyeLevel: () => undefined }, eyeOffsetCm: 0 } as unknown as F16Lab3D;
  const c = new F16Controller(host, lab);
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
  return { w, c, sent, notes, lenses, hitNext, camera };
}

function click(c: F16Controller, hitNext: (h: PickHitF | null) => void, id: string, part = 'body') {
  hitNext({ id, part });
  c.onPointerDown(100, 100, 0);
  c.onPointerUp();
}

function drag(c: F16Controller, hitNext: (h: PickHitF | null) => void, id: string, part: string, from: { x: number; y: number }, to: { x: number; y: number }, steps = 20) {
  hitNext({ id, part });
  c.onPointerDown(from.x, from.y, 0);
  for (let i = 1; i <= steps; i++) {
    c.frame(0.03);
    c.onPointerMove(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  }
  for (let i = 0; i < 30; i++) c.frame(0.03);
  c.onPointerUp();
}

const last = (sent: F16Command[], type: F16Command['type']) => [...sent].reverse().find((s) => s.type === type);

describe('F16 · controlador', () => {
  it('la plancha: clic en el interruptor la enciende; arrastre vertical de la perilla sube la consigna', () => {
    const { w, c, sent, hitNext } = setup();
    click(c, hitNext, 'hotplate01', 'power');
    expect(w.bath.on).toBe(true);
    const sp0 = w.bath.setpointC;
    drag(c, hitNext, 'hotplate01', 'knob', { x: 300, y: 300 }, { x: 300, y: 250 });
    expect(w.bath.setpointC).toBeCloseTo(sp0 + 10, 1);
    expect(last(sent, 'setBathSetpoint')).toBeTruthy();
  });

  it('un bloque arrastrado se toma con la pinza y se suelta en el baño o en el calorímetro, bajado con la pinza', () => {
    const { w, c, sent, notes, hitNext } = setup();
    dispatchF16(w, { type: 'setLid', on: false });
    const rack = G.blockRack.seat.blockAl;
    drag(c, hitNext, 'blockAl', 'block', { x: rack[0], y: rack[1] }, { x: G.bath.x, y: G.bath.y });
    expect((last(sent, 'grabBlock') as { tool: string }).tool).toBe('tongs');
    expect(notes).toContain('f16.hint.tongs');
    expect(w.blocks.blockAl.place).toBe('bath');
    drag(c, hitNext, 'blockAl', 'block', { x: G.bath.x, y: G.bath.y }, { x: G.cal.x, y: G.cal.y });
    expect(w.blocks.blockAl.place).toBe('cal');
    expect((last(sent, 'placeBlock') as { dropCm: number }).dropCm).toBe(1);
    expect(w.evidence['err:E39'] ?? 0).toBe(0);
  });

  it('una sonda arrastrada al hielo queda en el hielo; el medidor conecta con un clic en su toma', () => {
    const { w, c, hitNext } = setup();
    drag(c, hitNext, 'probe1', 'rod', { x: 108, y: 51 }, { x: G.ice.x, y: G.ice.y });
    expect(w.probes.probe1.place).toBe('ice');
    click(c, hitNext, 'meter01', 'plug:probe1');
    expect(w.probes.probe1.connected).toBe(true);
  });

  it('la jarra: el arrastre vertical cambia los mL y el clic carga la probeta; la probeta se lee con la vista real', () => {
    const { w, c, lenses, hitNext } = setup({ x: G.cylinder.x, y: -150, z: 20 });
    drag(c, hitNext, 'jug01', 'body', { x: 300, y: 300 }, { x: 300, y: 300 + 50 / 0.8 });
    expect(c.fillMl).toBe(150);
    click(c, hitNext, 'jug01');
    expect(w.cylinder.ml).toBe(150);
    click(c, hitNext, 'cyl01');
    const r = w.readings[w.readingOrder[w.readingOrder.length - 1]];
    expect(r.kind).toBe('volume');
    expect(lenses).toContain('cyl01');
  });

  it('el soporte se traba con un clic y la fuente arrastrada hasta la barra se acopla al extremo metálico', () => {
    const { w, c, hitNext } = setup();
    click(c, hitNext, 'barCu', 'lock');
    expect(w.bars.barCu.locked).toBe(true);
    drag(c, hitNext, 'source01', 'body', { x: 390, y: G.source.parkY }, { x: 390, y: G.bars.y.barCu });
    expect(w.source.bar).toBe('barCu');
    expect(w.source.end).toBe('metal');
  });

  it('un termopar soltado sobre la barra se prende en esa posición y su arrastre lo corre por la barra', () => {
    const { w, c, hitNext } = setup();
    drag(c, hitNext, 'tc2', 'clip', { x: 470, y: 30 }, { x: G.bars.x0 + 12, y: G.bars.y.barAl });
    expect(w.tcs.tc2.bar).toBe('barAl');
    expect(w.tcs.tc2.xCm).toBeCloseTo(12, 0);
    drag(c, hitNext, 'tc2', 'clip', { x: G.bars.x0 + 12, y: G.bars.y.barAl }, { x: G.bars.x0 + 18, y: G.bars.y.barAl });
    expect(w.tcs.tc2.xCm).toBeCloseTo(18, 0);
  });

  it('el registrador: clic en «rec» graba y otra vez detiene; clic en el intervalo lo cambia', () => {
    const { w, c, hitNext } = setup();
    for (const tc of ['tc1', 'tc2', 'tc3'] as const) click(c, hitNext, 'logger01', `plug:${tc}`);
    expect(w.tcs.tc3.connected).toBe(true);
    const i0 = w.logger.intervalS;
    click(c, hitNext, 'logger01', 'rate');
    expect(w.logger.intervalS).not.toBe(i0);
    click(c, hitNext, 'logger01', 'rec');
    expect(w.recording).not.toBeNull();
    click(c, hitNext, 'logger01', 'rec');
    expect(w.recording).toBeNull();
  });

  it('el termómetro leído de costado lleva paralaje; de frente, no', () => {
    const side = setup({ x: G.thermo.x, y: -60, z: 80 });
    click(side.c, side.hitNext, 'thermo01');
    const rs = side.w.readings[side.w.readingOrder[side.w.readingOrder.length - 1]];
    expect(rs.qualityFlags).toContain('PARALLAX');
    const front = setup({ x: G.thermo.x, y: -60, z: 25 });
    click(front.c, front.hitNext, 'thermo01');
    const rf = front.w.readings[front.w.readingOrder[front.w.readingOrder.length - 1]];
    expect(rf.qualityFlags).not.toContain('PARALLAX');
  });

  it('un rechazo del dominio se avisa con su texto', () => {
    const { c, notes, hitNext } = setup();
    click(c, hitNext, 'balance01', 'body');
    expect(notes).toContain('f16.cmd.EMPTY_PAN');
  });
});
