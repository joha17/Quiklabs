/** Conecta el escenario 3D con la tienda: abre vistas, aplica visibilidad y corte, vigila el rendimiento y el contexto. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PROCESSES } from '../../atlas/processes';
import { SCENES } from '../../atlas/structures';
import { AtlasScene, type PaintStats } from '../../engine/atlas/AtlasScene';
import { AtlasSchematic } from '../../engine/atlas/AtlasSchematic';
import { defaultCut } from '../../engine/atlas/clipping';
import type { AtlasHost } from '../../engine/atlas/host';
import { Stage } from '../../engine/atlas/Stage';
import { pickQuality, type QualityLevel } from '../../engine/quality';
import { t } from '../i18n';
import { Icon } from './Icon';
import { sceneContext } from './runtime';
import { reduced, sameFrame, useAtlas } from './store';
import { lengthText, partName, sceneName, u } from './texts';

const NO_PIECES = {};
const IDLE = { prev: null, cur: null, alpha: 1 };

export function hasWebGL2(): boolean {
  try {
    if (new URLSearchParams(location.search).has('esquema')) return false;
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

export function AtlasCanvas({ onGesture }: { onGesture: () => void }) {
  const setting = useAtlas((s) => s.settings.quality);
  const [auto, setAuto] = useState<QualityLevel>('HIGH');
  const quality: QualityLevel = setting === 'AUTO' ? auto : setting;
  const [flat, setFlat] = useState(() => !hasWebGL2());
  /** Cambia para montar un lienzo nuevo cuando el contexto no vuelve solo. */
  const [mount, setMount] = useState(0);
  const [labels, setLabels] = useState<HTMLDivElement | null>(null);
  const gesture = useRef(onGesture);
  useEffect(() => { gesture.current = onGesture; });

  const stage = useMemo(() => {
    const st = useAtlas.getState;
    const host: AtlasHost = {
      t,
      reducedMotion: () => reduced(st()),
      frame: () => (sameFrame({ sceneId: stageRef.current?.atlas.sceneId ?? '', world: st().runtime.world }) ? st().runtime.frame() : IDLE),
      labelMode: () => st().settings.labels,
      dragPieces: () => st().drag,
      select: (id, stack) => st().select(id, stack),
      enter: (id) => st().enter(id),
      canEnter: (id) => !!SCENES[st().sceneId].enter[id],
      movePiece: (id, offset, volumes) => st().movePiece(id, offset, volumes),
      pieceFixed: (id) => st().toast('info', u('pieceFixed', { n: partName(id) })),
      scale: (bar) => st().set({ scale: bar }),
      busy: (on) => { if (st().busy !== on) st().set({ busy: on }); },
      gesture: () => gesture.current(),
    };
    return new Stage(host, quality);
    // Un nivel de calidad nuevo rehace el escenario; la cámara se conserva abajo.
  }, [quality]);
  const stageRef = useRef(stage);
  stageRef.current = stage;

  useEffect(() => {
    // En desarrollo React monta, desmonta y vuelve a montar: el mismo escenario tiene que poder retomarse.
    stage.start();
    useAtlas.getState().set({ stage });
    return () => { stage.dispose(); if (useAtlas.getState().stage === stage) useAtlas.getState().set({ stage: null }); };
  }, [stage]);

  // ── Abrir la vista pedida ──
  const sceneId = useAtlas((s) => s.sceneId);
  const request = useAtlas((s) => s.request);
  const sex = useAtlas((s) => s.settings.sex);
  const key = useAtlas((s) => sceneContext(s.sceneId, s.world, s.settings.sex).key);
  const opened = useRef<{ stage: Stage | null; seq: number; camera: ReturnType<Stage['rig']['snapshot']> | null; sceneId: string }>({ stage: null, seq: -1, camera: null, sceneId: '' });
  useEffect(() => {
    const s = useAtlas.getState();
    const o = opened.current;
    const fresh = request.seq !== o.seq;
    // La misma vista rehecha (otro parámetro, otro modelo corporal, otra calidad) conserva la cámara,
    // salvo que nadie la haya movido: los dos cuerpos no miden lo mismo y cada uno tiene su encuadre.
    const keep = !fresh && o.sceneId === sceneId ? (o.stage === stage ? stage.rig.snapshot() : o.camera) : null;
    const home = !fresh && o.sceneId === sceneId && o.stage === stage && stage.atHome;
    const { params } = sceneContext(sceneId, s.runtime.world, sex);
    s.send({ type: 'LOAD' });
    stage.open({ sceneId, key, params, sex, direction: fresh && o.stage === stage ? request.direction : 'none', via: request.via, camera: home ? null : keep ?? request.camera }, () => {
      stage.sizeM = SCENES[sceneId].size;
      stage.extent = stage.atlas.bounds.radius * 2;
      const c = defaultCut(stage.atlas.kit!.cut, stage.atlas.bounds);
      useAtlas.getState().set({ sceneCut: c });
      const now = useAtlas.getState();
      stage.cut = now.cut === undefined ? c : now.cut;
      opened.current = { stage, seq: request.seq, camera: null, sceneId };
    }).then((ok) => { if (ok) useAtlas.getState().send({ type: 'READY' }); }, (e: unknown) => {
      console.error(e);
      useAtlas.getState().send({ type: 'FAIL' });
    });
    return () => { if (opened.current.stage === stage) opened.current.camera = stage.rig.snapshot(); };
    // `key` resume los parámetros que cambian la geometría.
  }, [stage, sceneId, request, sex, key]);

  // ── Aspecto de las piezas ──
  const selected = useAtlas((s) => s.selected);
  const hidden = useAtlas((s) => s.hidden);
  const ghosted = useAtlas((s) => s.ghosted);
  const isolated = useAtlas((s) => s.isolated);
  const explode = useAtlas((s) => s.explode);
  const pieces = useAtlas((s) => s.world.pieces[s.sceneId]) ?? NO_PIECES;
  const processId = useAtlas((s) => (sameFrame(s) ? s.world.processId : null));
  const phase = useAtlas((s) => s.world.model?.stage ?? 0);
  const cut = useAtlas((s) => (s.cut === undefined ? s.sceneCut : s.cut));
  const labelMode = useAtlas((s) => s.settings.labels);
  const viewPhase = useAtlas((s) => s.viewPhase);
  useEffect(() => {
    const focus = processId ? (PROCESSES[processId].focus?.[phase] ?? []) : [];
    stage.setView({ hidden: new Set(hidden), ghosted: new Set(ghosted), isolated, selected, hovered: null, focus, explode, offsets: pieces });
  }, [stage, selected, hidden, ghosted, isolated, explode, pieces, processId, phase, labelMode, viewPhase]);
  useEffect(() => stage.setCut(cut), [stage, cut]);

  // ── Rendimiento: con calidad automática baja de nivel si el dibujo no alcanza 28 fps durante el proceso ──
  const perf = useRef({ n: 0, ms: 0 });
  const stats = useRef<PaintStats>({ calls: 0, triangles: 0, ms: 0 });
  const onStats = useCallback((x: PaintStats) => {
    stats.current = x;
    (window as unknown as { __atlasStats?: PaintStats }).__atlasStats = x;
    const s = useAtlas.getState();
    if (s.settings.quality !== 'AUTO' || s.play !== 'PROCESS_PLAYING' || s.busy || document.hidden || x.ms > 400) return;
    const p = perf.current;
    p.n++;
    p.ms += x.ms;
    if (p.n >= 90) {
      const q = pickQuality(1000 / (p.ms / p.n), stage.atlas.quality);
      perf.current = { n: 0, ms: 0 };
      if (q !== stage.atlas.quality) setAuto(q);
    }
  }, [stage]);

  // ── Pérdida del contexto gráfico ──
  const lost = useCallback(() => {
    useAtlas.getState().save();
    useAtlas.getState().send({ type: 'LOST' });
  }, []);
  const restored = useCallback(() => useAtlas.getState().send({ type: 'RECOVERED' }), []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
    const s = useAtlas.getState();
    const k = e.key.toLowerCase();
    if (stage.controller.key(k)) { /* la cámara ya se movió */ } else if (k === '0') stage.home();
    else if (k === ' ') s.setPlaying(s.play !== 'PROCESS_PLAYING');
    else if (k === 'n') { if (s.world.model) s.nextEvent(); }
    else if (k === 'r') { if (s.world.model) s.restart(); }
    else if (k === 'h' && s.selected) s.toggleHidden(s.selected);
    else if (k === 'enter' && s.selected) s.enter(s.selected);
    else if (k === 'backspace') s.back();
    else return;
    e.preventDefault();
  };

  const busy = useAtlas((s) => s.busy);
  const bar = useAtlas((s) => s.scale);
  const d = SCENES[sceneId];
  return (
    <div className={`a-canvas${busy ? ' is-busy' : ''}`} role="application" tabIndex={0} aria-label={u('canvas', { n: sceneName(sceneId) })} aria-describedby="atlas-canvas-help" onKeyDown={onKeyDown} data-testid="atlas-canvas" data-scene={sceneId} data-ready={viewPhase === 'ready' && !busy} data-quality={quality}>
      <p id="atlas-canvas-help" className="sr-only">{u('canvasHelp')}</p>
      <div className="a-paint">
        {labels && (flat ? <AtlasSchematic stage={stage} labels={labels} /> : <AtlasScene key={`${mount}:${quality}`} stage={stage} labels={labels} quality={quality} onLost={lost} onRestored={restored} onStats={onStats} />)}
      </div>
      <div className="a-labels" ref={setLabels} aria-hidden="true" />
      <div className="a-foot">
        <span className="a-chip" title={t(`atlas.fidelity.${d.fidelity}`)}>{flat ? u('schematic2d') : t(`atlas.fidelity.${d.fidelity}`)}</span>
        {bar ? <span className="a-scale" data-testid="atlas-scale"><i style={{ width: `${bar.px}px` }} />{lengthText(bar)}</span> : <span className="a-scale a-none" data-testid="atlas-scale">{u('noScale')}</span>}
      </div>
      <div className="a-zoom" role="group" aria-label={u('camera')}>
        <button type="button" className="a-icon" aria-label={u('zoomIn')} title={u('zoomIn')} onClick={() => stage.rig.zoom(1.3)}><Icon name="plus" /></button>
        <button type="button" className="a-icon" aria-label={u('zoomOut')} title={u('zoomOut')} onClick={() => stage.rig.zoom(1 / 1.3)}><Icon name="minus" /></button>
        <button type="button" className="a-icon" aria-label={u('resetCamera')} title={u('resetCamera')} onClick={() => stage.home()}><Icon name="home" /></button>
      </div>
      {(viewPhase === 'lost' || viewPhase === 'error') && (
        <div className="a-fail" role="alert">
          <h2>{u(viewPhase === 'lost' ? 'lostTitle' : 'errorTitle')}</h2>
          <p>{u(viewPhase === 'lost' ? 'lostText' : 'errorText')}</p>
          <div className="a-tools">
            <button type="button" className="a-btn a-primary" onClick={() => { setMount((n) => n + 1); if (viewPhase === 'lost') restored(); else { const s = useAtlas.getState(); useAtlas.setState({ request: { ...s.request, seq: s.request.seq + 1e6, direction: 'none' } }); } }}>{u('retry')}</button>
            {!flat && <button type="button" className="a-btn" onClick={() => { setFlat(true); restored(); }}>{u('use2d')}</button>}
          </div>
        </div>
      )}
    </div>
  );
}
