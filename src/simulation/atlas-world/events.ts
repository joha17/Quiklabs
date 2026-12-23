import type { AtlasEvent, AtlasWorld } from './types';

const KEEP = 60;

/** Registra un hecho con secuencia y tic; se conservan los últimos `KEEP`. */
export function emit(w: AtlasWorld, code: AtlasEvent['code'], params: AtlasEvent['params'] = {}): void {
  w.events = [...w.events.slice(-(KEEP - 1)), { seq: ++w.seq, tick: w.tick, code, params }];
}
