/**
 * Tienda del atlas. Todo lo que hace la interfaz, el teclado y la demostración pasa por estas acciones. El mundo
 * científico vive en `runtime`; aquí solo se publica una copia para la interfaz (a lo sumo unas 8 veces por segundo).
 */
import { create } from 'zustand';
import { createActor } from 'xstate';
import { ACTORS, type ActorDef } from '../../atlas/actors';
import { PROCESSES } from '../../atlas/processes';
import { SESSIONS } from '../../atlas/sessions';
import { SCENES, partsOf } from '../../atlas/structures';
import type { CutState } from '../../engine/atlas/clipping';
import type { Direction } from '../../engine/atlas/ScaleNavigator';
import type { Stage } from '../../engine/atlas/Stage';
import type { ScaleBar } from '../../engine/atlas/scaleBar';
import type { AtlasId } from '../../labs/registry';
import type { AtlasCommand } from '../../simulation/atlas-world/commands';
import type { PieceVolumes } from '../../simulation/atlas-world/geometry';
import type { AtlasWorld, Params, Vec3 } from '../../simulation/atlas-world/types';
import { paramDef } from '../../atlas/params';
import { navigationMachine, type NavEvent, type ProcessPhase, type ViewPhase } from './navigation.machine';
import { clearVisit, loadPrefs, loadVisit, MAX_BOOKMARKS, savePrefs, saveVisit, type Bookmark, type Settings, type Visit } from './persistence';
import { AtlasRuntime, sceneOf } from './runtime';
import { paramName, partName, processName, sceneName, sessionName, stagesOf, u } from './texts';

export type Panel = 'tree' | 'processes' | 'actors' | 'bookmarks';
export type Dialog = 'help' | 'settings' | 'compare' | null;
export interface Toast { id: number; level: 'info' | 'warn'; text: string }
export interface ViewRequest { seq: number; direction: Direction; via: string | null; camera: Visit['camera'] }

const HISTORY = 40;
const UI_MS = 120;

export interface AtlasState {
  sessionId: AtlasId;
  sceneId: string;
  request: ViewRequest;
  viewPhase: ViewPhase;
  play: ProcessPhase;
  world: AtlasWorld;
  runtime: AtlasRuntime;
  stage: Stage | null;
  history: Visit[];
  selected: string | null;
  /** Todo lo que había bajo el último clic, de adelante hacia atrás. */
  stack: string[];
  actorId: string | null;
  hidden: string[];
  ghosted: string[];
  isolated: string | null;
  explode: number;
  cut: CutState | null | undefined;
  /** Corte con que se presenta la vista abierta. */
  sceneCut: CutState | null;
  drag: boolean;
  busy: boolean;
  scale: ScaleBar | null;
  panel: Panel;
  left: boolean;
  right: boolean;
  dialog: Dialog;
  settings: Settings;
  systemReduced: boolean;
  bookmarks: Bookmark[];
  compare: { a: AtlasWorld | null; b: AtlasWorld | null };
  toasts: Toast[];
  announcement: string;
  demo: { step: number; total: number; caption: string } | null;

  send(e: NavEvent): void;
  enterSession(id: AtlasId, resume?: boolean): void;
  openScene(id: string, o?: { direction?: Direction; via?: string | null; keep?: boolean }): void;
  enter(part: string): void;
  back(): void;
  toBody(): void;
  openProcess(id: string, params?: Params): void;
  returnToProcess(): void;
  closeProcess(): void;
  openActor(a: ActorDef): void;
  command(c: AtlasCommand): boolean;
  setPlaying(on: boolean): void;
  nextEvent(): void;
  restart(): void;
  select(id: string | null, stack?: string[]): void;
  toggleHidden(id: string): void;
  toggleGhost(id: string): void;
  isolate(id: string | null): void;
  showAll(): void;
  setExplode(k: number): void;
  setCut(c: CutState | null): void;
  movePiece(id: string, offset: Vec3, volumes: PieceVolumes): void;
  nudge(id: string, d: Vec3): void;
  set(p: Partial<Pick<AtlasState, 'panel' | 'left' | 'right' | 'dialog' | 'drag' | 'scale' | 'busy' | 'stage' | 'demo' | 'sceneCut' | 'systemReduced' | 'actorId'>>): void;
  setSettings(p: Partial<Settings>): void;
  addBookmark(name?: string): void;
  openBookmark(id: string): void;
  removeBookmark(id: string): void;
  keepState(slot: 'a' | 'b'): void;
  openState(slot: 'a' | 'b'): void;
  toast(level: Toast['level'], text: string): void;
  dismiss(id: number): void;
  announce(text: string): void;
  frame(dt: number): void;
  save(): void;
}

export const sameFrame = (s: Pick<AtlasState, 'sceneId' | 'world'>): boolean => sceneOf(s.world) === s.sceneId;
export const reduced = (s: Pick<AtlasState, 'settings' | 'systemReduced'>): boolean => s.settings.reducedMotion ?? s.systemReduced;

const nav = createActor(navigationMachine);
let seq = 0;
let toastId = 0;
let lastUi = 0;
let lastSaid = 0;

const CLEAN = { selected: null, stack: [] as string[], actorId: null, hidden: [] as string[], ghosted: [] as string[], isolated: null, explode: 0, cut: undefined, drag: false };

export const useAtlas = create<AtlasState>()((set, get) => {
  const prefs = typeof localStorage === 'undefined' ? null : loadPrefs();
  const runtime = new AtlasRuntime(1, 'afh01');
  const request = (direction: Direction, via: string | null = null, camera: Visit['camera'] = null): ViewRequest => ({ seq: ++seq, direction, via, camera });

  const visit = (): Visit => {
    const s = get();
    return {
      sessionId: s.sessionId, sceneId: s.sceneId, selected: s.selected, camera: s.stage?.rig.snapshot() ?? null, hidden: s.hidden, ghosted: s.ghosted, isolated: s.isolated,
      explode: s.explode, cut: s.cut, world: s.runtime.world,
    };
  };
  const push = () => ({ history: [...get().history, visit()].slice(-HISTORY) });
  const publish = () => set({ world: get().runtime.world });
  const say = (text: string) => set({ announcement: text });

  const show = (v: Visit, direction: Direction) => {
    get().runtime.load(v.world);
    set({
      ...CLEAN, sessionId: v.sessionId, sceneId: v.sceneId, selected: v.selected, hidden: v.hidden, ghosted: v.ghosted, isolated: v.isolated, explode: v.explode, cut: v.cut, world: v.world,
      request: request(direction, null, v.camera),
    });
    nav.send({ type: 'LOAD' });
    nav.send({ type: v.world.processId ? 'RESUME_PROCESS' : 'CLOSE_PROCESS' });
    say(sceneName(v.sceneId));
  };

  /** Cambios que hay que contar tras un paso del modelo: de tramo, de fase o el final. */
  const after = (before: AtlasWorld) => {
    const s = get();
    const w = s.runtime.world;
    if (w === before) return;
    const m = w.model;
    const scene = sceneOf(w);
    if (scene && scene !== s.sceneId && sceneOf(before) === s.sceneId) {
      set({ ...CLEAN, sceneId: scene, world: w, request: request('in') });
      nav.send({ type: 'LOAD' });
    }
    const now = Date.now();
    if (m && (m.stage !== before.model?.stage || m.leg !== before.model?.leg) && (s.play !== 'PROCESS_PLAYING' || now - lastSaid > 2500)) {
      lastSaid = now;
      const st = stagesOf(w.processId!, w.params)[m.stage];
      if (st) say(u('say.stage', { n: st.n }));
    }
    if (m?.done && !before.model?.done) {
      nav.send({ type: 'FINISH' });
      say(u('say.done', { n: processName(w.processId!) }));
    }
  };

  const run = (c: AtlasCommand): boolean => {
    const s = get();
    const before = s.runtime.world;
    const r = s.runtime.dispatch(c);
    if (!r.ok) {
      s.toast('warn', u(`reject.${r.code}`));
      return false;
    }
    publish();
    after(before);
    s.stage?.invalidate();
    return true;
  };

  nav.subscribe((x) => set({ viewPhase: x.value.view as ViewPhase, play: x.value.process as ProcessPhase }));

  return {
    sessionId: 'afh01', sceneId: SESSIONS.afh01.rootSceneId, request: { seq: 0, direction: 'none', via: null, camera: null },
    viewPhase: 'loading', play: 'BROWSING', world: runtime.world, runtime, stage: null, history: [], ...CLEAN, sceneCut: null, busy: true, scale: null,
    panel: 'tree', left: true, right: true, dialog: null, settings: prefs?.settings ?? { quality: 'AUTO', labels: 'all', theme: 'dark', reducedMotion: null, sex: 'f', speed: 1 },
    systemReduced: false, bookmarks: prefs?.bookmarks ?? [], compare: { a: null, b: null }, toasts: [], announcement: '', demo: null,

    send: (e) => nav.send(e),

    enterSession(id, resume = true) {
      const { visit: v, discarded } = resume ? loadVisit(id) : { visit: null, discarded: false };
      if (!resume) clearVisit(id);
      set({ history: [], dialog: null, compare: { a: null, b: null }, panel: 'tree' });
      if (v) {
        show(v, 'none');
        // Volver al cuerpo sin nada tocado no es «retomar»: se entra igual que la primera vez.
        if (v.world.processId || v.sceneId !== SESSIONS[id].rootSceneId) get().toast('info', u('resumed'));
      } else {
        const rt = get().runtime;
        rt.load({ ...new AtlasRuntime((Date.now() & 0x7fffffff) || 1, id).world });
        rt.dispatch({ type: 'openSession', sessionId: id });
        set({ ...CLEAN, sessionId: id, sceneId: SESSIONS[id].rootSceneId, world: rt.world, request: request('none') });
        nav.send({ type: 'LOAD' });
        nav.send({ type: 'CLOSE_PROCESS' });
        if (discarded) get().toast('warn', u('discarded'));
      }
    },

    openScene(id, o = {}) {
      const s = get();
      if (!SCENES[id] || id === s.sceneId) return;
      set({ ...(o.keep ? {} : push()), ...CLEAN, sceneId: id, request: request(o.direction ?? 'jump', o.via ?? null) });
      nav.send({ type: 'LOAD' });
      if (s.play === 'PROCESS_PLAYING' && sceneOf(s.runtime.world) !== id) nav.send({ type: 'PAUSE' });
      say(sceneName(id));
    },

    enter(part) {
      const to = SCENES[get().sceneId].enter[part];
      if (to) get().openScene(to, { direction: 'in', via: part });
    },

    back() {
      const h = get().history;
      if (!h.length) return;
      set({ history: h.slice(0, -1) });
      show(h[h.length - 1], 'out');
    },

    toBody() {
      get().openScene(SESSIONS[get().sessionId].rootSceneId, { direction: 'out' });
    },

    openProcess(id, params) {
      const s = get();
      const d = PROCESSES[id];
      if (!d) return;
      const first = d.legs?.[0] ?? d.scene;
      const own: Params = d.params.includes('sex') ? { sex: s.settings.sex } : {};
      const back = push();
      if (!d.sessions.includes(s.sessionId)) {
        const to = d.sessions[0];
        set({ sessionId: to });
        s.runtime.dispatch({ type: 'openSession', sessionId: to });
        s.toast('info', u('nowIn', { n: sessionName(to) }));
      }
      if (!run({ type: 'openProcess', processId: id, params: { ...own, ...params } })) return;
      const same = first === get().sceneId;
      set({ ...back, ...(same ? { actorId: null, isolated: null, hidden: [], ghosted: [] } : { ...CLEAN, sceneId: first, request: request(s.history.length || s.stage ? 'in' : 'none') }), right: get().right });
      if (!same) nav.send({ type: 'LOAD' });
      nav.send({ type: 'OPEN_PROCESS' });
      say(u('say.process', { n: processName(id) }));
    },

    returnToProcess() {
      const to = sceneOf(get().runtime.world);
      if (to) get().openScene(to, { direction: 'jump' });
    },

    closeProcess() {
      run({ type: 'closeProcess' });
      nav.send({ type: 'CLOSE_PROCESS' });
    },

    openActor(a) {
      get().openProcess(a.process, a.params);
      const w = get().runtime.world;
      if (w.processId !== a.process) return;
      const here = partsOf(get().sceneId).includes(a.part);
      set({ actorId: a.id, selected: here ? a.part : null });
    },

    command: run,

    setPlaying(on) {
      const s = get();
      const w = s.runtime.world;
      if (!w.model) return;
      if (on && w.model.done && !run({ type: 'restart' })) return;
      if (on && !sameFrame({ sceneId: s.sceneId, world: get().runtime.world })) get().returnToProcess();
      nav.send({ type: on ? 'PLAY' : 'PAUSE' });
      publish();
      s.stage?.invalidate();
    },

    nextEvent() {
      nav.send({ type: 'PAUSE' });
      if (!sameFrame(get())) get().returnToProcess();
      run({ type: 'nextEvent' });
    },

    restart() {
      if (!sameFrame(get())) get().returnToProcess();
      run({ type: 'restart' });
      const to = sceneOf(get().runtime.world);
      if (to && to !== get().sceneId) get().openScene(to, { direction: 'out', keep: true });
    },

    select(id, stack) {
      set({ selected: id, stack: stack ?? (id ? [id] : []), actorId: null });
      if (id) say(partName(id));
    },
    toggleHidden(id) {
      const h = get().hidden;
      set({ hidden: h.includes(id) ? h.filter((x) => x !== id) : [...h, id], isolated: null });
    },
    toggleGhost(id) {
      const h = get().ghosted;
      set({ ghosted: h.includes(id) ? h.filter((x) => x !== id) : [...h, id] });
    },
    isolate: (id) => set({ isolated: id }),
    showAll() {
      set({ hidden: [], ghosted: [], isolated: null });
    },
    setExplode: (k) => set({ explode: Math.min(1, Math.max(0, k)) }),
    setCut: (c) => set({ cut: c }),

    movePiece(id, offset, volumes) {
      const s = get();
      const r = s.runtime.dispatch({ type: 'movePiece', sceneId: s.sceneId, pieceId: id, offset, volumes });
      publish();
      if (r.ok && r.code === 'CONTACT') {
        const e = r.world.events[r.world.events.length - 1];
        say(u('say.contact', { a: partName(id), b: partName(String(e.params.with)) }));
      }
    },

    nudge(id, d) {
      const s = get();
      if (!s.stage) return;
      const at = s.runtime.world.pieces[s.sceneId]?.[id] ?? [0, 0, 0];
      const k = s.stage.atlas.bounds.radius * 0.08;
      s.movePiece(id, [at[0] + d[0] * k, at[1] + d[1] * k, at[2] + d[2] * k], s.stage.atlas.pieceVolumes());
    },

    set: (p) => set(p),
    setSettings(p) {
      set({ settings: { ...get().settings, ...p } });
      get().stage?.invalidate();
      savePrefs({ settings: get().settings, bookmarks: get().bookmarks, last: get().sessionId });
    },

    addBookmark(name) {
      const s = get();
      const v = visit();
      const on = v.world.processId && sameFrame(s) ? processName(v.world.processId) : null;
      const b: Bookmark = { id: `m${Date.now().toString(36)}`, name: name?.trim() || [sceneName(s.sceneId), on].filter(Boolean).join(' · '), visit: v };
      set({ bookmarks: [...s.bookmarks, b].slice(-MAX_BOOKMARKS) });
      savePrefs({ settings: s.settings, bookmarks: get().bookmarks, last: s.sessionId });
      s.toast('info', u('bookmarked', { n: b.name }));
    },
    openBookmark(id) {
      const b = get().bookmarks.find((x) => x.id === id);
      if (!b) return;
      set(push());
      show(b.visit, 'jump');
    },
    removeBookmark(id) {
      set({ bookmarks: get().bookmarks.filter((b) => b.id !== id) });
      savePrefs({ settings: get().settings, bookmarks: get().bookmarks, last: get().sessionId });
    },

    keepState(slot) {
      const w = get().runtime.world;
      if (w.model) set({ compare: { ...get().compare, [slot]: w } });
    },
    openState(slot) {
      const w = get().compare[slot];
      if (!w) return;
      set(push());
      show({ ...visit(), world: w, sceneId: sceneOf(w) ?? get().sceneId, camera: sceneOf(w) === get().sceneId ? visit().camera : null }, 'none');
      set({ dialog: null });
    },

    toast(level, text) {
      const id = ++toastId;
      set({ toasts: [...get().toasts.slice(-2), { id, level, text }] });
    },
    dismiss: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) }),
    announce: say,

    frame(dt) {
      const s = get();
      if (s.play !== 'PROCESS_PLAYING' || s.viewPhase !== 'ready' || s.busy) return;
      const before = s.runtime.world;
      s.runtime.discrete = reduced(s);
      s.runtime.advance(dt, s.settings.speed);
      after(before);
      s.stage?.invalidate();
      const now = performance.now();
      if (now - lastUi > UI_MS || s.runtime.world.model?.done) {
        lastUi = now;
        publish();
      }
    },

    save() {
      const s = get();
      saveVisit(visit());
      savePrefs({ settings: s.settings, bookmarks: s.bookmarks, last: s.sessionId });
    },
  };
});
nav.start();
/** Asa de inspección para las pruebas de navegador, como en los laboratorios. */
if (typeof window !== 'undefined') (window as unknown as { __atlas: typeof useAtlas }).__atlas = useAtlas;

export const actorById = (id: string | null): ActorDef | null => ACTORS.find((a) => a.id === id) ?? null;
/** Cambios pendientes que piden reinicio, con sus nombres. */
export const pendingText = (w: AtlasWorld): string => w.pendingRestart.filter((k) => paramDef(k)).map(paramName).join(', ');
