/**
 * Puente entre el reloj de pantalla y el mundo del atlas: acumula tiempo, da pasos fijos de 0,05 s y guarda el paso
 * anterior para dibujar entre ambos. También registra las series de la gráfica. No conoce React.
 */
import { PROCESSES } from '../../atlas/processes';
import { SCENES } from '../../atlas/structures';
import { MODELS } from '../../simulation/atlas-models';
import type { AtlasCommand } from '../../simulation/atlas-world/commands';
import { DT, type AtlasWorld, type DispatchResult, type ModelState, type Params } from '../../simulation/atlas-world/types';
import { createWorld, dispatch, stepWorld } from '../../simulation/atlas-world/world';

export interface Series { ids: string[]; t: number[]; v: Array<Array<number | null>> }
const MAX_POINTS = 240;
/** Con movimiento reducido el dibujo se renueva por fases o cada tanto, no en cada fotograma. */
const HOLD_S = 1.6;

export const sceneOf = (w: Readonly<AtlasWorld>): string | null => {
  if (!w.processId) return null;
  const d = PROCESSES[w.processId];
  return d.legs ? d.legs[Math.min(d.legs.length - 1, Number(w.model?.leg ?? 0))] : d.scene;
};
/** Estado que dibuja la vista: en los recorridos, el del tramo actual. */
export const drawnModel = (w: Readonly<AtlasWorld>): ModelState | null => (w.model?.sub as ModelState | undefined) ?? w.model;

/** Parámetros con que se construye la geometría y clave que obliga a rehacerla. */
export function sceneContext(sceneId: string, w: Readonly<AtlasWorld>, sex: 'f' | 'm'): { params: Params; key: string } {
  const on = sceneOf(w) === sceneId;
  const params: Params = on ? { ...(w.model?.p ?? {}), ...(drawnModel(w)?.p ?? {}) } : {};
  const dep = SCENES[sceneId]?.depends;
  return { params, key: `${sceneId}|${sex}|${dep ? String(params[dep] ?? '') : ''}` };
}

export class AtlasRuntime {
  world: AtlasWorld;
  prev: ModelState | null = null;
  series: Series = { ids: [], t: [], v: [] };
  private acc = 0;
  private stride = 1;
  private count = 0;
  private held: ModelState | null = null;
  private heldFor = 0;
  discrete = false;

  constructor(seed: number, sessionId: string) {
    this.world = createWorld(seed, sessionId);
  }

  /** Reemplaza el mundo completo (retomar, volver a una vista anterior). */
  load(world: AtlasWorld): void {
    this.world = world;
    this.prev = null;
    this.acc = 0;
    this.held = null;
    this.resetSeries();
  }

  dispatch(c: AtlasCommand): DispatchResult {
    const before = this.world.model;
    const r = dispatch(this.world, c);
    if (r.ok) {
      this.world = r.world;
      if (r.world.model !== before) {
        this.prev = null;
        this.held = null;
        this.acc = 0;
      }
      if (c.type === 'openProcess' || c.type === 'restart' || c.type === 'resetParams' || c.type === 'closeProcess') this.resetSeries();
      else if (c.type === 'nextEvent') this.sample(true);
    }
    return r;
  }

  /** Avanza `dt` segundos de pantalla a la velocidad dada; devuelve cuántos pasos dio. */
  advance(dt: number, speed: number): number {
    if (!this.world.model || this.world.model.done) return 0;
    this.acc += Math.min(dt, 0.25) * speed;
    const n = Math.floor(this.acc / DT + 1e-9);
    this.acc -= n * DT;
    for (let i = 0; i < n; i++) {
      this.prev = this.world.model;
      this.world = stepWorld(this.world, 1);
      this.sample(false);
    }
    this.heldFor += dt;
    return n;
  }

  frame(): { prev: ModelState | null; cur: ModelState | null; alpha: number } {
    const cur = this.world.model;
    const sub = cur?.sub as ModelState | undefined;
    if (this.discrete && cur) {
      const h = this.held;
      if (!h || h.stage !== cur.stage || h.leg !== cur.leg || this.heldFor >= HOLD_S || cur.done) {
        this.held = cur;
        this.heldFor = 0;
      }
      const at = this.held!;
      return { prev: null, cur: (at.sub as ModelState | undefined) ?? at, alpha: 1 };
    }
    const alpha = Math.min(1, this.acc / DT);
    if (!sub) return { prev: this.prev, cur, alpha };
    return { prev: this.prev?.subId === cur!.subId ? ((this.prev?.sub as ModelState | undefined) ?? null) : null, cur: sub, alpha };
  }

  private resetSeries(): void {
    const d = this.world.processId ? PROCESSES[this.world.processId] : null;
    const ids = d?.plot ?? [];
    this.series = { ids, t: [], v: ids.map(() => []) };
    this.stride = 1;
    this.count = 0;
    this.sample(true);
  }

  private sample(force: boolean): void {
    const { model, modelId } = this.world;
    if (!model || !modelId || !this.series.ids.length) return;
    if (!force && this.count++ % this.stride) return;
    const o = MODELS[modelId].observe(model);
    const s = this.series;
    s.t.push(model.t);
    s.ids.forEach((id, i) => {
      const x = o[id];
      s.v[i].push(typeof x === 'number' && Number.isFinite(x) ? x : null);
    });
    if (s.t.length >= MAX_POINTS) {
      // Se queda uno de cada dos puntos: la gráfica siempre muestra el recorrido entero.
      const keep = (_: unknown, i: number) => i % 2 === 0;
      s.t = s.t.filter(keep);
      s.v = s.v.map((c) => c.filter(keep));
      this.stride *= 2;
    }
  }
}
