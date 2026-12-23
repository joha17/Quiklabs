/** Atlas — guardado: lo que se escribe se recupera igual; lo dañado o de otra versión se descarta sin romper la sesión. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parsePrefs, parseVisit, parseWorld, type Visit } from '../../app/atlas/persistence';
import { AtlasRuntime, sceneOf } from '../../app/atlas/runtime';
import { observe, validate } from '../../simulation/atlas-world/world';
import { PROCESS_IDS, cmd, open, play } from '../helpersAtlas';

const json = <T,>(x: T): any => JSON.parse(JSON.stringify(x));
const visit = (id: string, s = 8): Visit => {
  const world = { ...play(open(id), s), sessionId: 'afh04' };
  return { sessionId: 'afh04', sceneId: sceneOf(world)!, selected: null, camera: { pos: [1, 2, 30], target: [0, 1, 0] }, hidden: [], ghosted: [], isolated: null, explode: 0.4, cut: null, world };
};

describe('atlas · guardado', () => {
  it.each(PROCESS_IDS)('%s: retoma el mismo estado y sigue igual que si no se hubiera cerrado', (id) => {
    const v = visit(id);
    const back = parseVisit(json(v))!;
    expect(back.world.model).toEqual(v.world.model);
    expect(back.camera).toEqual(v.camera);
    expect(play(back.world, 4).model).toEqual(play(v.world, 4).model);
    // Cabe de sobra en el almacenamiento del navegador.
    expect(JSON.stringify(v).length).toBeLessThan(12_000);
  });

  it('un estado de modelo incompatible reinicia el proceso, pero conserva parámetros y vista', () => {
    const v = json(visit('heartCycle'));
    v.world.params.heartRate = 110;
    for (const bad of [{ ...v.world.model, v: 'no' }, { ...v.world.model, v: [1, 2, null] }, {}, null, { ...v.world.model, t: 'x' }]) {
      const w = parseWorld({ ...v.world, model: bad }, 'afh04')!;
      expect(w.processId).toBe('heartCycle');
      expect(w.params.heartRate).toBe(110);
      expect(w.model!.t).toBe(0);
      expect(validate(w)).toEqual([]);
    }
  });

  it('un balance roto no se acepta como estado guardado', () => {
    const v = json(visit('heartCycle'));
    v.world.model.v[7] += 500;
    expect(parseWorld(v.world, 'afh04')!.model!.t).toBe(0);
  });

  it('descarta lo que no se puede leer', () => {
    const v = json(visit('heartCycle'));
    for (const x of [null, 3, 'x', [], {}, { ...v, sceneId: 'nada' }, { ...v, sessionId: 'afh12' }, { ...v, world: { ...v.world, version: 2 } }, { ...v, world: { ...v.world, processId: 'nada' } }]) expect(parseVisit(x)).toBeNull();
  });

  it('corrige campo por campo lo que no cuadra', () => {
    const v = json(visit('heartCycle'));
    const p = parseVisit({ ...v, selected: 'nada', hidden: ['leftVentricle', 'nada', 7], explode: 9, camera: { pos: [0, 0, 0], target: [0, 0, 0] }, cut: { axis: 'w' }, world: { ...v.world, params: { heartRate: 9999, x: 1 } } })!;
    expect(p.selected).toBeNull();
    expect(p.hidden).toEqual(['leftVentricle']);
    expect([p.explode, p.camera, p.cut]).toEqual([0, null, undefined]);
    expect(p.world.params.heartRate).toBe(70);
    expect(p.world.params).not.toHaveProperty('x');
  });

  it('las preferencias dañadas vuelven a los valores iniciales y una marca rota no arrastra a las demás', () => {
    expect(parsePrefs('x').settings).toEqual(DEFAULT_SETTINGS);
    expect(parsePrefs({ version: 99, settings: { theme: 'light' } }).settings).toEqual(DEFAULT_SETTINGS);
    const p = parsePrefs({ version: 1, settings: { theme: 'light', quality: 'ULTRA', speed: 3 }, last: 'afh03', bookmarks: [{ id: 'a', name: 'Bien', visit: json(visit('krebs')) }, { id: 'b', name: 'Mal', visit: {} }, null] });
    expect(p.settings).toMatchObject({ theme: 'light', quality: 'AUTO', speed: 1 });
    expect(p.bookmarks.map((b) => b.id)).toEqual(['a']);
    expect(p.last).toBe('afh03');
  });
});

describe('atlas · reloj', () => {
  it('avanza en pasos fijos: el mismo tiempo en fotogramas distintos da el mismo estado', () => {
    const run = (dt: number, n: number) => {
      const r = new AtlasRuntime(7, 'afh04');
      r.dispatch({ type: 'openProcess', processId: 'heartCycle' });
      for (let i = 0; i < n; i++) r.advance(dt, 1);
      return r;
    };
    const a = run(1 / 64, 640);
    const b = run(1 / 32, 320);
    expect(a.world.model!.t).toBeCloseTo(10, 6);
    expect(b.world.model).toEqual(a.world.model);
  });
  it('la calidad y la velocidad no cambian los valores en el mismo instante del proceso', () => {
    const r = new AtlasRuntime(7, 'afh04');
    r.dispatch({ type: 'openProcess', processId: 'heartCycle' });
    for (let i = 0; i < 80; i++) r.advance(0.0625, 2);
    expect(observe(r.world)).toEqual(observe(play(open('heartCycle'), 10)));
  });
  it('la gráfica conserva el recorrido entero sin crecer sin límite', () => {
    const r = new AtlasRuntime(7, 'afh04');
    r.dispatch({ type: 'openProcess', processId: 'glycemia' });
    for (let i = 0; i < 6000; i++) r.advance(0.05, 1);
    expect(r.series.t.length).toBeLessThan(240);
    expect(r.series.t[0]).toBe(0);
    expect(r.series.t[r.series.t.length - 1]).toBeGreaterThan(270);
  });
  it('restaurar las piezas desmontadas las devuelve a su sitio', () => {
    let w = open('heartCycle');
    w = cmd(w, { type: 'movePiece', sceneId: 'heart', pieceId: 'aorta', offset: [3, 0, 0], volumes: { aorta: [{ k: 'ell', c: [0, 0, 0], r: [1, 1, 1] }] } });
    expect(w.pieces.heart.aorta).toEqual([3, 0, 0]);
    expect(cmd(w, { type: 'restorePieces', sceneId: 'heart' }).pieces.heart).toBeUndefined();
  });
});
