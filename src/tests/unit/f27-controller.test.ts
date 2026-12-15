/**
 * F27 — controlador de la escena: los gestos del ratón se traducen en los comandos físicos del dominio (sin Three.js).
 * La vista se simula: el puntero en píxeles ES la coordenada de la mesada en cm (x a lo largo, y en profundidad).
 */
import { describe, expect, it } from 'vitest';
import { F27Controller, type PickHitF, type ViewAdapterF } from '../../engine/f27/controller';
import type { F27Host } from '../../engine/f27/host';
import type { F27Lab3D } from '../../engine/f27/F27Lab3D';
import type { F27Command } from '../../simulation/f27-world/commands';
import { dispatchF27 } from '../../simulation/f27-world/world';
import { GEOF27, partSpot } from '../../simulation/f27-world/geometry';
import { worldF27 } from '../helpersF27';

const G = GEOF27;

function setup() {
  const w = worldF27({ scientificMode: 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) dispatchF27(w, { type: 'equipPpe', item, on: true });
  dispatchF27(w, { type: 'startWork' });
  const sent: F27Command[] = [];
  const lens: string[] = [];
  const host = {
    runtime: { world: w, dispatch: (c: F27Command) => (sent.push(c), dispatchF27(w, c)) },
    t: (k: string) => k, getSelected: () => null, select: () => undefined, notify: () => undefined, sound: () => undefined,
    onLens: (x: string | null) => x && lens.push(x),
    reducedMotion: () => true, guidedHints: () => true, showNames: () => false, nameTag: (id: string) => id,
  } as unknown as F27Host;
  const lab = { camera: { position: () => ({ x: 100, y: -200, z: 60 }), focusObject: () => undefined, eyeLevel: () => undefined } } as unknown as F27Lab3D;
  const c = new F27Controller(host, lab);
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
  return { w, c, sent, lens, hitNext };
}

type S = ReturnType<typeof setup>;

function click(s: S, id: string, part = 'body') {
  s.hitNext({ id, part });
  s.c.onPointerDown(100, 100, 0);
  s.c.onPointerUp();
}

function drag(s: S, id: string, part: string, from: [number, number], to: [number, number], steps = 20) {
  s.hitNext({ id, part });
  s.c.onPointerDown(from[0], from[1], 0);
  for (let i = 1; i <= steps; i++) {
    s.c.frame(0.03);
    s.c.onPointerMove(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
  }
  for (let i = 0; i < 12; i++) s.c.frame(0.03);
  s.c.onPointerUp();
}

const last = (s: S, type: F27Command['type']) => [...s.sent].reverse().find((x) => x.type === type) as Record<string, unknown> | undefined;

describe('F27 · controlador', () => {
  it('arrastrar un módulo de la bandeja a un zócalo lo enchufa apoyándolo (sin caída)', () => {
    const s = setup();
    drag(s, 'r100', 'body', G.tray.r100, G.slots.s3);
    expect(last(s, 'placePart')).toMatchObject({ id: 'r100', slot: 's3', dropCm: 1 });
    expect(s.w.slots.s3).toBe('r100');
    expect(partSpot(s.w, 'r100')).toEqual(G.slots.s3);
  });

  it('un zócalo ocupado no acepta otro módulo: vuelve a la bandeja', () => {
    const s = setup();
    drag(s, 'r100', 'body', G.tray.r100, G.slots.s3);
    const n = s.sent.filter((x) => x.type === 'placePart').length;
    drag(s, 'r680', 'body', G.tray.r680, G.slots.s3);
    expect(s.sent.filter((x) => x.type === 'placePart').length).toBe(n);
    expect(s.w.slots.s3).toBe('r100');
  });

  it('el módulo cerca del zócalo del LCR va al medidor; sacarlo del tablero lo devuelve a la bandeja', () => {
    const s = setup();
    drag(s, 'c100n', 'body', G.tray.c100n, [(G.lcrSocket.x0 + G.lcrSocket.x1) / 2, (G.lcrSocket.y0 + G.lcrSocket.y1) / 2]);
    expect(s.w.lcr.part).toBe('c100n');
    drag(s, 'c100n', 'body', [256, 26], [200, 40]);
    expect(s.w.lcr.part).toBeNull();
  });

  it('la ficha del generador se clava en la fila más cercana del canto frontal', () => {
    const s = setup();
    drag(s, 'lead01', 'plug', [G.rows.IN, G.jackY[0]], [G.rows.S + 1, G.jackY[0]]);
    expect(last(s, 'setLead')).toMatchObject({ row: 'S' });
    expect(s.w.lead).toBe('S');
    // Lejos del tablero vuelve a su fila sin comando nuevo.
    const n = s.sent.filter((x) => x.type === 'setLead').length;
    drag(s, 'lead01', 'plug', [G.rows.S, G.jackY[0]], [200, 50]);
    expect(s.sent.filter((x) => x.type === 'setLead').length).toBe(n);
  });

  it('las puntas y la pinza van a los bornes de prueba de atrás', () => {
    const s = setup();
    const py = (G.postY[0] + G.postY[1]) / 2;
    drag(s, 'ch2p', 'tip', G.scopeProbes.ch2p, [G.rows.N2, py]);
    expect(s.w.scope.ch2.tip).toBe('N2');
    drag(s, 'gnd01', 'clip', G.scopeProbes.gnd01, [G.rows.GND, py]);
    expect(s.w.scope.ground).toBe('GND');
    // Una punta no va a GND (no hay borne de señal allí).
    drag(s, 'ch1p', 'tip', G.scopeProbes.ch1p, [G.rows.GND, py]);
    expect(s.w.scope.ch1.tip).toBe('none');
  });

  it('los botones del generador y del osciloscopio envían sus comandos', () => {
    const s = setup();
    click(s, 'gen01', 'power');
    expect(s.w.gen.on).toBe(true);
    click(s, 'gen01', 'mode');
    expect(s.w.gen.mode).toBe('square');
    click(s, 'gen01', 'outz');
    expect(s.w.gen.outZ).toBe('low');
    click(s, 'gen01', 'display');
    expect(s.sent[s.sent.length - 1].type).toBe('readGen');
    expect(s.lens).toContain('gen01');
    click(s, 'scope01', 'inv');
    expect(s.w.scope.inv).toBe(true);
    click(s, 'scope01', 'x10b');
    expect(s.w.scope.ch2.x10).toBe(true);
    click(s, 'scope01', 'trig');
    expect(s.w.scope.trigger).toBe('rise');
  });

  it('la perilla de frecuencia sube con el arrastre hacia arriba y la base de tiempo cambia con la rueda', () => {
    const s = setup();
    const f0 = s.w.gen.freq;
    drag(s, 'gen01', 'freq', [100, 100], [100, 40]);
    expect(s.w.gen.freq).toBeGreaterThan(f0 * 1.3);
    s.hitNext({ id: 'scope01', part: 'tdiv' });
    s.c.onPointerMove(10, 10);
    const t0 = s.w.scope.tdiv;
    expect(s.c.onWheel(-1)).toBe(true);
    expect(s.w.scope.tdiv).toBeGreaterThan(t0);
  });

  it('atajos: d acciona la llave de descarga, g lee el generador y m el multímetro', () => {
    const s = setup();
    s.c.onKeyDown('d', false);
    expect(s.w.key).toBe(true);
    s.c.onKeyDown('d', false);
    expect(s.w.key).toBe(false);
    s.c.onKeyDown('g', false);
    expect(s.sent[s.sent.length - 1].type).toBe('readGen');
    s.c.onKeyDown('m', false);
    expect(s.sent[s.sent.length - 1].type).toBe('readMeter');
  });

  it('el dial del multímetro rota off → VAC → AAC y las puntas se apoyan sobre un zócalo', () => {
    const s = setup();
    click(s, 'dmm01', 'dial');
    expect(s.w.meter.mode).toBe('VAC');
    drag(s, 'leads01', 'body', [288, 29], [G.slots.s3[0], G.slots.s3[1] + 5.5]);
    expect(s.w.meter.leads).toBe('s3');
  });

  it('con el generador encendido, tomar un módulo del lazo se rechaza y queda enchufado', () => {
    const s = setup();
    drag(s, 'r100', 'body', G.tray.r100, G.slots.s3);
    click(s, 'gen01', 'power');
    drag(s, 'r100', 'body', G.slots.s3, [200, 40]);
    expect(s.w.slots.s3).toBe('r100');
    expect(s.w.evidence['err:E18']).toBeGreaterThan(0);
    expect(s.c.held).toBeNull();
  });
});
