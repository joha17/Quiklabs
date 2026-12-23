/**
 * Guardado local del atlas: preferencias y marcadores en una clave, y en otra por sesión, dónde se quedó cada una. Todo
 * lo leído se valida pieza por pieza; lo que no cuadra se descarta o se reconstruye, y siempre se retoma en pausa. Un
 * mundo completo ocupa unos 5 kB, así que basta localStorage.
 */
import { paramDef, checkParam } from '../../atlas/params';
import { PROCESSES } from '../../atlas/processes';
import { SCENES, partsOf } from '../../atlas/structures';
import type { CutState } from '../../engine/atlas/clipping';
import type { CameraSnap } from '../../engine/atlas/host';
import type { QualitySetting } from '../../engine/quality';
import { isAtlasId, type AtlasId } from '../../labs/registry';
import { MODELS } from '../../simulation/atlas-models';
import { findInvalidNumbers } from '../../simulation/atlas-world/conservation';
import type { AtlasWorld, ModelState, Params, Vec3 } from '../../simulation/atlas-world/types';
import { createWorld, defaultParams, dispatch } from '../../simulation/atlas-world/world';

export const SAVE_VERSION = 1;
export const PREFS_KEY = 'quiklabs.atlas.v1';
export const sessionKey = (id: AtlasId) => `${PREFS_KEY}.${id}`;

/** Un lugar al que se puede volver: vista, cámara, lo que se ocultó y el mundo con su proceso. */
export interface Visit {
  sessionId: AtlasId;
  sceneId: string;
  selected: string | null;
  camera: CameraSnap | null;
  hidden: string[];
  ghosted: string[];
  isolated: string | null;
  explode: number;
  /** `undefined`: el corte con que se presenta la vista. */
  cut: CutState | null | undefined;
  world: AtlasWorld;
}
export interface Bookmark { id: string; name: string; visit: Visit }
export interface Settings {
  quality: QualitySetting;
  labels: 'all' | 'selected' | 'none';
  theme: 'dark' | 'light';
  /** `null`: lo que diga el sistema. */
  reducedMotion: boolean | null;
  sex: 'f' | 'm';
  speed: number;
}
export const SPEEDS = [0.25, 0.5, 1, 2, 4];
export const DEFAULT_SETTINGS: Settings = { quality: 'AUTO', labels: 'all', theme: 'dark', reducedMotion: null, sex: 'f', speed: 1 };
export interface Prefs { settings: Settings; bookmarks: Bookmark[]; last: AtlasId | null }
export const MAX_BOOKMARKS = 40;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const vec = (x: unknown): Vec3 | null => (Array.isArray(x) && x.length === 3 && x.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e6) ? (x as Vec3) : null);
const between = (x: unknown, a: number, b: number): x is number => typeof x === 'number' && x >= a && x <= b;

function parseCamera(x: unknown): CameraSnap | null {
  if (!isObj(x)) return null;
  const pos = vec(x.pos);
  const target = vec(x.target);
  return pos && target && pos.some((n, i) => Math.abs(n - target[i]) > 1e-6) ? { pos, target } : null;
}

function parseCut(x: unknown): CutState | null | undefined {
  if (x === null) return null;
  if (!isObj(x) || !['x', 'y', 'z', 'free'].includes(x.axis as string) || !between(x.at, -1, 1)) return undefined;
  return { axis: x.axis as CutState['axis'], at: x.at, flip: x.flip === true, az: between(x.az, -180, 180) ? x.az : 45, el: between(x.el, -90, 90) ? x.el : 20 };
}

/** ¿`a` tiene la misma forma que un estado recién creado por la versión actual del modelo? */
export function sameShape(a: unknown, ref: unknown, depth = 0): boolean {
  if (depth > 6) return true;
  if (Array.isArray(ref)) return Array.isArray(a) && (ref.length === 0 || a.length === 0 || a.every((x) => typeof x === typeof ref[0] || x === null || ref[0] === null));
  if (isObj(ref)) return isObj(a) && Object.keys(ref).every((k) => k in a && (depth > 0 && (k === 'sub' || k === 'p') ? isObj(a[k]) : sameShape(a[k], ref[k], depth + 1)));
  if (ref === null || a === null) return true;
  return typeof a === typeof ref;
}

/** Mundo guardado: `null` si no sirve; si solo el estado del modelo es incompatible, el proceso vuelve a empezar. */
export function parseWorld(x: unknown, sessionId: AtlasId): AtlasWorld | null {
  if (!isObj(x) || x.version !== 1) return null;
  const seed = typeof x.seed === 'number' && Number.isInteger(x.seed) ? x.seed : 1;
  let w = createWorld(seed, sessionId);
  const pieces: AtlasWorld['pieces'] = {};
  if (isObj(x.pieces)) for (const [s, p] of Object.entries(x.pieces)) {
    if (!SCENES[s] || !isObj(p)) continue;
    const own = partsOf(s);
    pieces[s] = Object.fromEntries(Object.entries(p).filter(([k, v]) => own.includes(k) && vec(v))) as Record<string, Vec3>;
  }
  const id = x.processId;
  if (id === null || id === undefined) return { ...w, pieces };
  if (typeof id !== 'string' || !PROCESSES[id]) return null;
  const d = PROCESSES[id];
  const params: Params = defaultParams(d);
  if (isObj(x.params)) for (const k of d.params) if (k in x.params && !checkParam(k, x.params[k])) params[k] = x.params[k] as Params[string];
  const r = dispatch(w, { type: 'openProcess', processId: id, params });
  if (!r.ok) return null;
  w = { ...r.world, pieces };
  const m = x.model;
  const model = MODELS[d.model];
  if (x.modelId !== d.model || !isObj(m) || !sameShape(m, w.model) || findInvalidNumbers(m).length) return w;
  try {
    const state = m as unknown as ModelState;
    if (model.validate(state).length || Object.values(model.observe(state)).some((v) => typeof v === 'number' && !Number.isFinite(v))) return w;
    // El modelo guardado conserva sus parámetros; los que esperan un reinicio se vuelven a marcar.
    const pending = d.params.filter((k) => paramDef(k)!.restart && k in state.p && state.p[k] !== params[k]);
    return { ...w, tick: between(x.tick, 0, 1e9) ? x.tick : 0, timeS: between(x.timeS, 0, 1e9) ? x.timeS : 0, model: state, pendingRestart: pending };
  } catch {
    return w;
  }
}

export function parseVisit(x: unknown): Visit | null {
  if (!isObj(x) || !isAtlasId(x.sessionId) || typeof x.sceneId !== 'string' || !SCENES[x.sceneId]) return null;
  const world = parseWorld(x.world, x.sessionId);
  if (!world) return null;
  const own = partsOf(x.sceneId);
  const ids = (l: unknown) => (Array.isArray(l) ? l.filter((i): i is string => typeof i === 'string' && own.includes(i)) : []);
  const one = (i: unknown) => (typeof i === 'string' && own.includes(i) ? i : null);
  return {
    sessionId: x.sessionId, sceneId: x.sceneId, selected: one(x.selected), camera: parseCamera(x.camera), hidden: ids(x.hidden), ghosted: ids(x.ghosted),
    isolated: one(x.isolated), explode: between(x.explode, 0, 1) ? x.explode : 0, cut: 'cut' in x ? parseCut(x.cut) : undefined, world,
  };
}

export function parsePrefs(x: unknown): Prefs {
  const out: Prefs = { settings: { ...DEFAULT_SETTINGS }, bookmarks: [], last: null };
  if (!isObj(x) || x.version !== SAVE_VERSION) return out;
  const s = isObj(x.settings) ? x.settings : {};
  const pick = <K extends keyof Settings>(k: K, ok: readonly Settings[K][]) => { if ((ok as readonly unknown[]).includes(s[k])) out.settings[k] = s[k] as Settings[K]; };
  pick('quality', ['AUTO', 'HIGH', 'MEDIUM', 'LOW']);
  pick('labels', ['all', 'selected', 'none']);
  pick('theme', ['dark', 'light']);
  pick('reducedMotion', [null, true, false]);
  pick('sex', ['f', 'm']);
  pick('speed', SPEEDS);
  if (Array.isArray(x.bookmarks)) for (const b of x.bookmarks.slice(0, MAX_BOOKMARKS)) {
    if (!isObj(b) || typeof b.id !== 'string' || typeof b.name !== 'string') continue;
    const visit = parseVisit(b.visit);
    if (visit) out.bookmarks.push({ id: b.id, name: b.name.slice(0, 80), visit });
  }
  if (isAtlasId(x.last)) out.last = x.last;
  return out;
}

// ── Almacenamiento ──
const read = (key: string): { raw: unknown; bad: boolean } => {
  try {
    const s = localStorage.getItem(key);
    return { raw: s === null ? null : JSON.parse(s), bad: false };
  } catch {
    return { raw: null, bad: true };
  }
};
const write = (key: string, value: unknown): boolean => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

export const loadPrefs = (): Prefs => parsePrefs(read(PREFS_KEY).raw);
export const savePrefs = (p: Prefs): boolean => write(PREFS_KEY, { version: SAVE_VERSION, ...p });
export const saveVisit = (v: Visit): boolean => write(sessionKey(v.sessionId), { version: SAVE_VERSION, visit: v });

/** `discarded`: había algo guardado, pero no se pudo aprovechar. */
export function loadVisit(id: AtlasId): { visit: Visit | null; discarded: boolean } {
  const { raw, bad } = read(sessionKey(id));
  if (raw === null) return { visit: null, discarded: bad };
  const visit = isObj(raw) && raw.version === SAVE_VERSION ? parseVisit(raw.visit) : null;
  return visit && visit.sessionId === id ? { visit, discarded: false } : { visit: null, discarded: true };
}
export function clearVisit(id: AtlasId): void {
  try { localStorage.removeItem(sessionKey(id)); } catch { /* sin almacenamiento no hay nada que borrar */ }
}
