/** Atlas — registros: once sesiones, menú completo, vistas que se construyen de verdad y presupuesto gráfico en cada calidad. */
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import es from '../../locales/es/atlas.json';
import { ACTORS, FAMILIES, actorScenes } from '../../atlas/actors';
import { OBS, PARAMS } from '../../atlas/params';
import { MENU, PROCESSES } from '../../atlas/processes';
import { SESSIONS, SESSION_IDS, pathTo, sessionTree, type TreeNode } from '../../atlas/sessions';
import { MODEL_CREDITS, SOURCES } from '../../atlas/sources';
import { SCENES, SCENE_IDS, SCALES, partsOf } from '../../atlas/structures';
import { Atlas3D } from '../../engine/atlas/Atlas3D';
import { femaleModel, loadModels, model, setModelSource } from '../../engine/atlas/models';
import type { QualityLevel } from '../../engine/quality';
import { ATLAS, ATLAS_IDS, LAB_IDS } from '../../labs/registry';
import { MODELS } from '../../simulation/atlas-models';
import { stepWorld } from '../../simulation/atlas-world/world';
import { PROCESS_IDS, open, play } from '../helpersAtlas';

const T = es.atlas as unknown as Record<string, Record<string, any>>;

describe('atlas · sesiones', () => {
  it('son exactamente once, de AFH-01 a AFH-11, sin nota ni entrega', () => {
    expect(ATLAS_IDS).toHaveLength(11);
    expect(SESSION_IDS.map((id) => SESSIONS[id].code)).toEqual(Array.from({ length: 11 }, (_, i) => `AFH-${String(i + 1).padStart(2, '0')}`));
    for (const s of Object.values(SESSIONS)) expect([s.graded, s.requiresSubmission, s.freeNavigation]).toEqual([false, false, true]);
    expect(ATLAS.every((a) => a.graded === false)).toBe(true);
    // No aparecen entre los laboratorios que se califican.
    expect(LAB_IDS.filter((id) => (ATLAS_IDS as readonly string[]).includes(id))).toEqual([]);
  });
  it('cada una empieza en un cuerpo completo, tiene procesos propios y llega al menos a una célula o molécula', () => {
    for (const s of Object.values(SESSIONS)) {
      expect(SCENES[s.rootSceneId].scale, s.id).toBe('organism');
      expect(s.processIds.length, s.id).toBeGreaterThanOrEqual(4);
      expect(s.structureIds.some((id) => SCALES.indexOf(SCENES[id].scale) >= 4), s.id).toBe(true);
    }
  });
  it('el árbol contiene cada vista una vez y toda vista tiene una ruta desde el cuerpo', () => {
    for (const id of SESSION_IDS) {
      const seen: string[] = [];
      const walk = (n: TreeNode) => { seen.push(n.id); n.children.forEach(walk); };
      walk(sessionTree(id));
      expect([...seen].sort()).toEqual([...SESSIONS[id].structureIds].sort());
      for (const v of SESSIONS[id].structureIds) {
        const p = pathTo(id, v);
        expect(p[0]).toBe(SESSIONS[id].rootSceneId);
        expect(p[p.length - 1]).toBe(v);
        expect(new Set(p).size).toBe(p.length);
      }
    }
  });
  it('todas las vistas se alcanzan desde alguna sesión', () => {
    const all = new Set(SESSION_IDS.flatMap((id) => SESSIONS[id].structureIds));
    expect(SCENE_IDS.filter((s) => !all.has(s))).toEqual([]);
  });
});

describe('atlas · menú, procesos y moléculas', () => {
  it('cada entrada del menú abre un proceso real y ningún proceso queda fuera', () => {
    const items = MENU.flatMap((g) => g.items);
    for (const i of items) expect(open(i).model, i).not.toBeNull();
    expect(PROCESS_IDS.filter((p) => !items.includes(p))).toEqual([]);
  });
  it('cada proceso apunta a modelo, vista, piezas, parámetros, lecturas y fuentes que existen', () => {
    for (const [id, d] of Object.entries(PROCESSES)) {
      expect(MODELS[d.model], id).toBeDefined();
      for (const s of [d.scene, ...(d.legs ?? [])]) expect(SCENES[s], `${id} → ${s}`).toBeDefined();
      for (const p of (d.focus ?? []).flat()) expect(partsOf(d.scene), `${id} → ${p}`).toContain(p);
      for (const p of d.params) expect(PARAMS, `${id} → ${p}`).toHaveProperty(p);
      for (const o of [...d.obs, ...(d.plot ?? [])]) expect(OBS, `${id} → ${o}`).toHaveProperty(o);
      expect(d.sources.length, id).toBeGreaterThan(0);
      for (const s of d.sources) expect(SOURCES, `${id} → ${s}`).toHaveProperty([s]);
      expect(d.sessions.length, id).toBeGreaterThan(0);
    }
  });
  it('los recorridos entre escalas pasan por cada tramo', () => {
    for (const id of ['airToAtp', 'foodToProtein']) {
      const legs = PROCESSES[id].legs!;
      const seen = new Set<number>();
      let w = open(id);
      for (let i = 0; i < 3000 && !w.model!.done; i++) { seen.add(Number(w.model!.leg)); w = stepWorld(w, 1); }
      expect([...seen]).toEqual(legs.map((_, i) => i));
    }
  });
  it('cada molécula tiene comportamiento: su proceso abre con sus parámetros y su pieza está en la vista', () => {
    for (const a of ACTORS) {
      expect(FAMILIES).toContain(a.family);
      const w = play(open(a.process, a.params), 5);
      expect(w.model!.ev + w.model!.t, a.id).toBeGreaterThan(0);
      expect(actorScenes(a).length, a.id).toBeGreaterThan(0);
      const legs = PROCESSES[a.process].legs ?? [PROCESSES[a.process].scene];
      expect(legs.some((s) => partsOf(s).includes(a.part)), `${a.id}: ${a.part}`).toBe(true);
      expect(SOURCES).toHaveProperty([a.source]);
    }
  });
});

describe('atlas · textos', () => {
  const need = (group: string, ids: Iterable<string>) => [...ids].filter((i) => T[group][i] === undefined).map((i) => `${group}.${i}`);
  it('todo lo que se muestra tiene texto en español', () => {
    const P = Object.values(PROCESSES);
    expect([
      ...need('session', SESSION_IDS), ...need('scene', SCENE_IDS), ...need('part', new Set(SCENE_IDS.flatMap(partsOf))), ...need('process', PROCESS_IDS), ...need('group', MENU.map((g) => g.group)),
      ...need('param', Object.keys(PARAMS)), ...need('obs', Object.keys(OBS)), ...need('scale', SCALES), ...need('source', Object.keys(SOURCES)), ...need('actor', ACTORS.map((a) => a.id)), ...need('family', FAMILIES), ...need('cls', ACTORS.map((a) => a.cls)),
      ...need('action', P.flatMap((d) => d.actions ?? [])), ...need('fidelity', Object.values(SCENES).map((s) => s.fidelity)),
      ...need('option', Object.values(PARAMS).flatMap((d) => [...(('options' in d && d.options) || [])])),
      ...need('unit', [...Object.values(OBS).map((o) => o.unit), ...Object.values(PARAMS).map((d) => ('unit' in d && d.unit) || '')].filter(Boolean)),
    ]).toEqual([]);
  });
  it('cada proceso tiene un texto por fase', () => {
    for (const [id, d] of Object.entries(PROCESSES)) {
      const [key, n] = d.stages;
      const keys = Object.keys(T.stage).filter((k) => k === key || k.startsWith(`${key}_`));
      expect(keys.length, `${id} → ${key}`).toBeGreaterThan(0);
      for (const k of keys) {
        expect(T.stage[k].length, k).toBeGreaterThanOrEqual(Math.min(n, T.stage[k].length));
        for (const s of T.stage[k]) { expect(s.n, k).toBeTruthy(); expect(s.d, k).toBeTruthy(); }
      }
      expect(Math.max(...keys.map((k) => T.stage[k].length)), `${id} → ${key}`).toBeGreaterThanOrEqual(n);
    }
  });
  it('cada pieza tiene nombre y descripción', () => {
    for (const p of new Set(SCENE_IDS.flatMap(partsOf))) { expect(T.part[p].n, p).toBeTruthy(); expect(T.part[p].d, p).toBeTruthy(); }
  });
});

// Opciones que cambian la geometría de una vista.
const VARIANTS: Record<string, [string, readonly string[]]> = {
  jointTypes: ['jointType', PARAMS.jointType.options!], enzymeLab: ['enzyme', PARAMS.enzyme.options!], proteins: ['protein', PARAMS.protein.options!],
  gametogenesis: ['line', ['sperm', 'egg']], division: ['division', ['mitosis', 'meiosis']], hormoneSignal: ['hormoneClass', ['peptide', 'steroid']], wound: ['woundDepth', ['superficial', 'deep']],
};
interface Built { parts: Set<string>; cost: Record<QualityLevel, { calls: number; triangles: number }> }
const built: Record<string, Built> = {};

describe('atlas · vistas 3D', () => {
  beforeAll(async () => {
    // En la prueba los paquetes de modelos se leen del disco.
    setModelSource((pack) => { const b = readFileSync(`src/engine/atlas/models/${pack}.bin`); return Promise.resolve(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); });
    for (const id of SCENE_IDS) {
      const b: Built = { parts: new Set(), cost: { HIGH: { calls: 0, triangles: 0 }, MEDIUM: { calls: 0, triangles: 0 }, LOW: { calls: 0, triangles: 0 } } };
      for (const q of ['HIGH', 'MEDIUM', 'LOW'] as const) for (const sex of ['f', 'm'] as const) for (const v of VARIANTS[id]?.[1] ?? ['']) {
        const a = new Atlas3D(q);
        await a.open(id, { params: { sex, ...(v ? { [VARIANTS[id][0]]: v } : {}) }, sex });
        for (const p of a.kit!.parts.keys()) b.parts.add(p);
        const c = a.budget();
        b.cost[q] = { calls: Math.max(b.cost[q].calls, c.calls), triangles: Math.max(b.cost[q].triangles, c.triangles) };
        a.clear();
      }
      built[id] = b;
    }
  }, 300_000);

  it('los modelos reales se cargan y el atlas cita su procedencia', async () => {
    expect(await loadModels(['bones', 'muscles', 'vessels', 'brain', 'viscera', 'skin', 'skinF', 'organs'])).toBe(true);
    for (const id of ['heart.leftVentricle', 'kidney.cortex', 'larynx', 'facialM']) expect(model(id), id).toBeDefined();
    for (const c of MODEL_CREDITS) expect(T.ui[c.text]).toContain('CC Atribución 4.0');
  });
  it('cada vista dibuja exactamente las piezas de su ficha', () => {
    for (const id of SCENE_IDS) expect([...built[id].parts].sort(), id).toEqual([...partsOf(id)].sort());
  });
  it('el cuerpo femenino tiene sus propias proporciones y todo lo de dentro las sigue', async () => {
    await loadModels(['bones', 'skin', 'skinF']);
    // Medio ancho del tronco (sin brazos) a una altura relativa del cuerpo.
    const width = (g: THREE.BufferGeometry, at: number, max: number) => {
      const p = g.getAttribute('position');
      g.computeBoundingBox();
      const h = g.boundingBox!.max.y;
      let w = 0;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) / h - at) < 0.006 && Math.abs(p.getX(i)) / h < max) w = Math.max(w, Math.abs(p.getX(i)) / h);
      return w;
    };
    const [m, f] = [model('skin')!.geometry('HIGH'), femaleModel('skinF')!.geometry('HIGH')];
    const ratio = (g: THREE.BufferGeometry) => width(g, 0.645, 0.088) / width(g, 0.5, 0.115);
    expect(ratio(f)).toBeLessThan(ratio(m) * 0.88);
    expect(f.boundingBox!.max.y).toBeLessThan(m.boundingBox!.max.y * 0.96);
    // Los huesos siguen dentro de la piel: la pelvis se ensancha y el esqueleto baja de estatura con ella.
    for (const id of ['skull', 'pelvisBone', 'femora', 'humeri']) {
      const b = femaleModel(id)!.geometry('HIGH');
      b.computeBoundingBox();
      expect(f.boundingBox!.containsBox(b.boundingBox!), id).toBe(true);
    }
    const span = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.max.x; };
    expect(span(femaleModel('pelvisBone')!.geometry('HIGH'))).toBeGreaterThan(span(model('pelvisBone')!.geometry('HIGH')) * 0.94);
  });
  it('ninguna pasa de 200 llamadas ni de 500 000 triángulos en ninguna calidad', () => {
    for (const id of SCENE_IDS) for (const [q, c] of Object.entries(built[id].cost)) {
      expect(c.calls, `${id} ${q}`).toBeLessThanOrEqual(200);
      expect(c.triangles, `${id} ${q}`).toBeLessThanOrEqual(500_000);
    }
  });
  it('bajar la calidad nunca aumenta el coste', () => {
    for (const id of SCENE_IDS) {
      const { HIGH, MEDIUM, LOW } = built[id].cost;
      expect(MEDIUM.triangles, id).toBeLessThanOrEqual(HIGH.triangles);
      expect(LOW.triangles, id).toBeLessThanOrEqual(MEDIUM.triangles);
    }
  });
  it('las entradas a otra escala salen de una pieza que existe', () => {
    for (const [id, s] of Object.entries(SCENES)) for (const [p, to] of Object.entries(s.enter)) {
      expect(partsOf(id), `${id}.${p}`).toContain(p);
      expect(SCENES[to], `${id}.${p} → ${to}`).toBeDefined();
    }
  });
  it('dibuja el estado de su proceso sin posiciones inválidas', async () => {
    for (const [id, d] of Object.entries(PROCESSES)) {
      if (d.legs) continue;
      const a = new Atlas3D('LOW');
      let w = open(id);
      await a.open(d.scene, { params: w.model!.p, sex: 'f' });
      for (let i = 0; i < 12; i++) {
        const prev = w.model;
        w = stepWorld(w, 40);
        a.frame(prev, w.model, 0.5);
      }
      a.root.updateMatrixWorld(true);
      a.root.traverse((o) => { expect(o.matrixWorld.elements.every(Number.isFinite), `${id}: ${o.name || o.type}`).toBe(true); });
      a.clear();
    }
  }, 120_000);
});
