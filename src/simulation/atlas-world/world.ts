/**
 * Mundo del atlas: qué sesión y proceso están abiertos, con qué parámetros y en qué estado va el modelo. Paso fijo de
 * 0,05 s. Toda entrada llega como orden; aquí se valida y se calcula la consecuencia. La misma semilla con las mismas
 * órdenes en los mismos tics da exactamente el mismo estado.
 */
import { MODELS } from '../atlas-models';
import { cloneState } from '../atlas-models/define';
import { PROCESSES, type ProcessDef } from '../../atlas/processes';
import { checkParam, paramDef } from '../../atlas/params';
import { SESSION_IDS } from '../../atlas/sessions';
import type { AtlasCommand } from './commands';
import { findInvalidNumbers } from './conservation';
import { emit } from './events';
import { sweepPiece } from './geometry';
import { DT, type AtlasWorld, type DispatchResult, type Params, type Reading, type RejectCode, type Vec3 } from './types';

export function createWorld(seed: number, sessionId = 'afh01'): AtlasWorld {
  return { version: 1, tick: 0, timeS: 0, seed: seed | 0, rng: seed | 0, sessionId, processId: null, modelId: null, params: {}, pendingRestart: [], model: null, pieces: {}, events: [], seq: 0 };
}

export function defaultParams(d: ProcessDef): Params {
  const p: Params = {};
  for (const id of d.params) p[id] = d.defaults?.[id] ?? paramDef(id)!.def;
  return p;
}

function start(w: AtlasWorld, d: ProcessDef): void {
  w.model = MODELS[d.model].initialize({ ...w.params, ...d.fixed }, w.seed);
  w.modelId = d.model;
  w.pendingRestart = [];
}

const reject = (world: AtlasWorld, code: RejectCode): DispatchResult => ({ ok: false, world, code });
/** «Avanzar un evento» no busca más de 90 s de reproducción: un proceso estable o detenido (sin O2, sin ATP) no tiene siguiente. */
const NEXT_EVENT_TICKS = 1800;

export function dispatch(world: AtlasWorld, c: AtlasCommand): DispatchResult {
  const w: AtlasWorld = { ...world };
  const d = w.processId ? PROCESSES[w.processId] : null;
  switch (c.type) {
    case 'openSession':
      if (!(SESSION_IDS as readonly string[]).includes(c.sessionId)) return reject(world, 'UNKNOWN_SESSION');
      w.sessionId = c.sessionId;
      emit(w, 'SESSION', { id: c.sessionId });
      return { ok: true, world: w };
    case 'openProcess': {
      const nd = PROCESSES[c.processId];
      if (!nd) return reject(world, 'UNKNOWN_PROCESS');
      const params = defaultParams(nd);
      for (const [k, v] of Object.entries(c.params ?? {})) {
        if (!(k in params)) return reject(world, 'UNKNOWN_PARAM');
        const bad = checkParam(k, v);
        if (bad) return reject(world, bad);
        params[k] = v;
      }
      w.processId = c.processId;
      w.params = params;
      start(w, nd);
      emit(w, 'PROCESS', { id: c.processId });
      return { ok: true, world: w };
    }
    case 'closeProcess':
      w.processId = null;
      w.modelId = null;
      w.model = null;
      w.params = {};
      w.pendingRestart = [];
      return { ok: true, world: w };
    case 'setParam': {
      if (!d || !w.model) return reject(world, 'NO_PROCESS');
      if (!d.params.includes(c.id)) return reject(world, 'UNKNOWN_PARAM');
      const bad = checkParam(c.id, c.value);
      if (bad) return reject(world, bad);
      w.params = { ...w.params, [c.id]: c.value };
      if (paramDef(c.id)!.restart) {
        if (!w.pendingRestart.includes(c.id)) w.pendingRestart = [...w.pendingRestart, c.id];
      } else w.model = MODELS[d.model].apply(w.model, { type: 'setParam', payload: { id: c.id, value: c.value } });
      emit(w, 'PARAM', { id: c.id, value: String(c.value) });
      return { ok: true, world: w };
    }
    case 'resetParams': {
      if (!d || !w.model) return reject(world, 'NO_PROCESS');
      w.params = defaultParams(d);
      start(w, d);
      emit(w, 'RESTART');
      return { ok: true, world: w };
    }
    case 'action':
      if (!d || !w.model) return reject(world, 'NO_PROCESS');
      if (!d.actions?.includes(c.id)) return reject(world, 'UNKNOWN_ACTION');
      w.model = MODELS[d.model].apply(w.model, { type: c.id, payload: null });
      emit(w, 'ACTION', { id: c.id });
      return { ok: true, world: w };
    case 'restart':
      if (!d) return reject(world, 'NO_PROCESS');
      start(w, d);
      emit(w, 'RESTART');
      return { ok: true, world: w };
    case 'nextEvent': {
      if (!d || !w.model) return reject(world, 'NO_PROCESS');
      if (w.model.done) return reject(world, 'FINISHED');
      w.model = cloneState(w.model);
      const from = w.model.ev;
      for (let i = 0; i < NEXT_EVENT_TICKS && w.model.ev === from && !w.model.done; i++) tick(w);
      if (w.model.ev === from && !w.model.done) return reject(world, 'STEADY');
      return { ok: true, world: w };
    }
    case 'movePiece': {
      const scene = { ...(w.pieces[c.sceneId] ?? {}) };
      if (!c.volumes[c.pieceId]) return reject(world, 'UNKNOWN_PIECE');
      const from: Vec3 = scene[c.pieceId] ?? [0, 0, 0];
      const r = sweepPiece(c.pieceId, from, c.offset, c.volumes, scene);
      scene[c.pieceId] = r.offset;
      w.pieces = { ...w.pieces, [c.sceneId]: scene };
      emit(w, r.contact ? 'CONTACT' : 'PIECE', r.contact ? { id: c.pieceId, with: r.contact } : { id: c.pieceId });
      return r.contact ? { ok: true, world: w, code: 'CONTACT' } : { ok: true, world: w };
    }
    case 'restorePieces': {
      const pieces = { ...w.pieces };
      if (c.pieceId) {
        const scene = { ...(pieces[c.sceneId] ?? {}) };
        delete scene[c.pieceId];
        pieces[c.sceneId] = scene;
      } else delete pieces[c.sceneId];
      w.pieces = pieces;
      return { ok: true, world: w };
    }
  }
}

/** Un tic sobre un mundo cuyo `model` ya es una copia propia. */
function tick(w: AtlasWorld): void {
  const m = w.model!;
  const stage = m.stage;
  MODELS[w.modelId!].stepMut(m, DT);
  w.tick++;
  w.timeS = w.tick * DT;
  if (m.stage !== stage) emit(w, 'STAGE', { from: stage, to: m.stage });
  if (m.done) emit(w, 'DONE');
}

/** Avanza `n` tics; sin proceso abierto o ya terminado, no pasa nada. */
export function stepWorld(world: AtlasWorld, n = 1): AtlasWorld {
  if (!world.model || world.model.done) return world;
  const w: AtlasWorld = { ...world, model: cloneState(world.model) };
  for (let i = 0; i < n && !w.model!.done; i++) tick(w);
  return w;
}

export function observe(world: Readonly<AtlasWorld>): Reading[] {
  if (!world.model || !world.processId) return [];
  const raw = MODELS[world.modelId!].observe(world.model);
  const d = PROCESSES[world.processId];
  return [...new Set([...d.obs, ...(d.plot ?? [])])].map((id) => {
    const v = raw[id];
    const valid = typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
    return { id, value: valid ? v : null, valid };
  });
}

export function validate(world: Readonly<AtlasWorld>): string[] {
  if (!world.model) return [];
  return [...MODELS[world.modelId!].validate(world.model), ...findInvalidNumbers(world.model).map((p) => `NON_FINITE:${p}`)];
}
