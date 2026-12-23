/** Panel derecho: ficha de la estructura, del actor y del proceso (fase, parámetros, lecturas, gráfica y fuentes). */
import { useMemo, useState, type ReactNode } from 'react';
import { ACTORS, actorScenes } from '../../atlas/actors';
import { paramDef } from '../../atlas/params';
import { PROCESSES } from '../../atlas/processes';
import { SESSIONS } from '../../atlas/sessions';
import { SOURCES } from '../../atlas/sources';
import { SCENE_IDS, SCENES, partsOf } from '../../atlas/structures';
import { MODELS } from '../../simulation/atlas-models';
import { observe } from '../../simulation/atlas-world/world';
import { niceLength } from '../../simulation/core/units';
import { t } from '../i18n';
import { Icon, type IconName } from './Icon';
import { Plot } from './Plot';
import { actorById, pendingText, sameFrame, useAtlas } from './store';
import { actorName, lengthText, num, obsName, paramName, paramText, partName, unitName, processName, readingText, sceneName, stagesOf, u } from './texts';

function Section({ title, children, open = false, id }: { title: string; children: ReactNode; open?: boolean; id?: string }) {
  return (
    <details className="a-sec" open={open} data-testid={id}>
      <summary><span className="a-twist"><Icon name="chevron" /></span>{title}</summary>
      <div className="a-sec-body">{children}</div>
    </details>
  );
}

function Tool({ icon, label, on, onClick }: { icon: IconName; label: string; on?: boolean; onClick: () => void }) {
  return <button type="button" className="a-btn" aria-pressed={on} onClick={onClick}><Icon name={icon} />{label}</button>;
}

const MOVES: Array<[string, IconName, [number, number, number]]> = [
  ['up', 'up', [0, 1, 0]], ['down', 'down', [0, -1, 0]], ['left', 'left', [-1, 0, 0]], ['right', 'right', [1, 0, 0]], ['near', 'near', [0, 0, 1]], ['far', 'far', [0, 0, -1]],
];

function PartCard({ id }: { id: string }) {
  const s = useAtlas();
  const sceneId = s.sceneId;
  const into = SCENES[sceneId].enter[id];
  const others = useMemo(() => {
    const own = new Set(SESSIONS[s.sessionId].structureIds);
    return SCENE_IDS.filter((x) => x !== sceneId && partsOf(x).includes(id)).sort((a, b) => Number(own.has(b)) - Number(own.has(a))).slice(0, 8);
  }, [id, sceneId, s.sessionId]);
  const works = useMemo(() => Object.keys(PROCESSES).filter((p) => PROCESSES[p].focus?.some((f) => f.includes(id)) && partsOf(PROCESSES[p].scene).includes(id)), [id]);
  const actors = ACTORS.filter((a) => a.part === id);
  const moved = !!s.world.pieces[sceneId]?.[id];
  const fixed = s.stage?.atlas.kit?.parts.get(id)?.fixed;
  const under = s.stack.filter((x) => x !== id && partsOf(sceneId).includes(x));
  return (
    <section className="a-card" aria-labelledby="atlas-part" data-testid="atlas-part">
      <header>
        <p className="a-kicker">{u('structureIn', { n: sceneName(sceneId) })}</p>
        <h2 id="atlas-part">{partName(id)}</h2>
        <button type="button" className="a-icon" aria-label={u('deselect')} onClick={() => s.select(null)}><Icon name="close" /></button>
      </header>
      <p>{t(`atlas.part.${id}.d`)}</p>
      <p className="a-fn"><b>{u('function')}</b> {t(`atlas.part.${id}.f`)}</p>
      {into && <button type="button" className="a-btn a-primary a-wide" onClick={() => s.enter(id)}><Icon name="enter" />{u('entersTo', { n: sceneName(into) })}</button>}
      <div className="a-tools">
        <Tool icon="focus" label={u('frame')} onClick={() => s.stage?.frameSelection(id)} />
        <Tool icon="isolate" label={u('isolate')} on={s.isolated === id} onClick={() => s.isolate(s.isolated === id ? null : id)} />
        <Tool icon="ghost" label={u('ghost')} on={s.ghosted.includes(id)} onClick={() => s.toggleGhost(id)} />
        <Tool icon="eyeOff" label={u('hide')} on={s.hidden.includes(id)} onClick={() => s.toggleHidden(id)} />
      </div>
      {under.length > 0 && (
        <div className="a-rel"><h3>{u('under')}</h3><ul>{under.map((x) => <li key={x}><button type="button" className="a-link" onClick={() => s.select(x, s.stack)}>{partName(x)}</button></li>)}</ul></div>
      )}
      {actors.map((a) => <ActorFacts key={a.id} id={a.id} button={s.world.processId !== a.process} />)}
      <Section title={u('relations')}>
        <div className="a-rel"><h3>{u('belongs')}</h3><p>{sceneName(sceneId)}</p></div>
        {works.length > 0 && <div className="a-rel"><h3>{u('takesPart')}</h3><ul>{works.map((p) => <li key={p}><button type="button" className="a-link" onClick={() => s.openProcess(p)}>{processName(p)}</button></li>)}</ul></div>}
        {others.length > 0 && <div className="a-rel"><h3>{u('alsoIn')}</h3><ul>{others.map((x) => <li key={x}><button type="button" className="a-link" onClick={() => { s.openScene(x); s.select(id); }}>{sceneName(x)}</button></li>)}</ul></div>}
      </Section>
      <Section title={u('movePiece')}>
        {fixed ? <p className="a-hint">{u('fixedPiece')}</p> : (
          <>
            <p className="a-hint">{u('moveHint')}</p>
            <div className="a-moves">{MOVES.map(([k, icon, d]) => <button key={k} type="button" className="a-icon" aria-label={u(`move.${k}`)} title={u(`move.${k}`)} onClick={() => s.nudge(id, d)}><Icon name={icon} /></button>)}</div>
            <button type="button" className="a-btn" disabled={!moved} onClick={() => s.command({ type: 'restorePieces', sceneId, pieceId: id })}>{u('putBack')}</button>
          </>
        )}
      </Section>
    </section>
  );
}

function ActorFacts({ id, button }: { id: string; button: boolean }) {
  const a = actorById(id)!;
  const isolated = useAtlas((s) => s.isolated);
  const here = useAtlas((s) => partsOf(s.sceneId).includes(a.part));
  return (
    <div className="a-actor" data-testid="atlas-actor">
      <h3>{actorName(a)} <span className="a-chip">{t(`atlas.cls.${a.cls}`)}</span></h3>
      <dl>
        <dt>{u('compartment')}</dt><dd>{t(`atlas.actor.${id}.comp`)}</dd>
        <dt>{u(a.family === 'hormones' ? 'ligand' : 'inputs')}</dt><dd>{t(`atlas.actor.${id}.i`)}</dd>
        <dt>{u(a.family === 'hormones' ? 'response' : 'outputs')}</dt><dd>{t(`atlas.actor.${id}.o`)}</dd>
        <dt>{u('seenIn')}</dt><dd>{actorScenes(a).slice(0, 4).map(sceneName).join(', ')}</dd>
        <dt>{u('source')}</dt><dd><a href={SOURCES[a.source]} target="_blank" rel="noreferrer">{t(`atlas.source.${a.source}`)}</a></dd>
      </dl>
      {button ? <button type="button" className="a-btn" onClick={() => useAtlas.getState().openActor(a)}><Icon name="play" />{u('seeWorking')}</button>
        : here && <button type="button" className="a-btn" aria-pressed={isolated === a.part} onClick={() => useAtlas.getState().isolate(isolated === a.part ? null : a.part)}><Icon name="isolate" />{u('isolateWorking')}</button>}
    </div>
  );
}

function ParamControl({ id, value, def }: { id: string; value: number | string | boolean; def: number | string | boolean }) {
  const d = paramDef(id)!;
  const set = (v: number | string | boolean) => useAtlas.getState().command({ type: 'setParam', id, value: v });
  const field = `atlas-param-${id}`;
  const help = t(`atlas.param.${id}.d`);
  const range = d.kind === 'num' ? u(d.unit === 'rel' ? 'rangeRel' : 'range', { a: paramText(id, d.min!, false), b: paramText(id, d.max!, d.unit !== 'rel'), d: paramText(id, def, false) }) : u('defaultIs', { d: paramText(id, def) });
  return (
    <div className="a-param" data-param={id}>
      <div className="a-param-top">
        <label htmlFor={field}>{paramName(id)}</label>
        {d.kind === 'num' ? <NumberField id={id} value={Number(value)} set={set} /> : <output htmlFor={field}>{paramText(id, value)}</output>}
        <button type="button" className="a-icon a-small" disabled={value === def} aria-label={u('restoreParam', { n: paramName(id) })} title={u('restoreParam', { n: paramName(id) })} onClick={() => set(def)}><Icon name="restart" /></button>
      </div>
      {d.kind === 'num' && <input id={field} type="range" min={d.min} max={d.max} step={d.step} value={Number(value)} aria-valuetext={paramText(id, value)} aria-describedby={`${field}-h`} onChange={(e) => set(Number(e.target.value))} />}
      {d.kind === 'flag' && <input id={field} type="checkbox" role="switch" checked={value === true} aria-describedby={`${field}-h`} onChange={(e) => set(e.target.checked)} />}
      {d.kind === 'opt' && <select id={field} value={String(value)} aria-describedby={`${field}-h`} onChange={(e) => set(e.target.value)}>{d.options!.map((o) => <option key={o} value={o}>{t(`atlas.option.${o}`)}</option>)}</select>}
      <p id={`${field}-h`}>{help} {range}{d.restart && ` ${u('needsRestart')}`}</p>
    </div>
  );
}

/** Valor exacto escrito a mano. Se aplica con Intro o al salir; fuera del intervalo se rechaza con aviso y vuelve el anterior. */
function NumberField({ id, value, set }: { id: string; value: number; set: (v: number) => void }) {
  const d = paramDef(id)!;
  const [draft, setDraft] = useState<string | null>(null);
  const log = d.unit === 'loghz';
  const digits = log ? 0 : (String(d.step).split('.')[1] ?? '').length;
  const show = (log ? 10 ** value : value).toFixed(digits);
  const x = draft === null ? value : log ? Math.log10(Number(draft)) : Number(draft);
  const typed = draft !== null && draft.trim() !== '' && Number.isFinite(x);
  const commit = () => {
    if (typed && draft !== show) set(x);
    setDraft(null);
  };
  return (
    <span className="a-num">
      <input type="number" inputMode="decimal" step="any" value={draft ?? show} aria-label={u('typeValue', { n: paramName(id) })} aria-invalid={draft !== null && (!typed || x < d.min! || x > d.max!)} aria-describedby={`atlas-param-${id}-h`} style={{ width: `${Math.max(3, show.length + 1)}ch` }}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape') { setDraft(null); e.stopPropagation(); } }} />
      {unitName(log ? 'Hz' : d.unit!)}
    </span>
  );
}

function ProcessCard({ id }: { id: string }) {
  const s = useAtlas();
  const d = PROCESSES[id];
  const w = s.world;
  const m = w.model!;
  const here = sameFrame(s);
  const stages = stagesOf(id, w.params);
  const st = stages[m.stage];
  const loops = MODELS[d.model].loops;
  const readings = observe(w);
  const actor = actorById(s.actorId);
  const cmp = s.compare;
  return (
    <section className="a-card a-process" aria-labelledby="atlas-process" data-testid="atlas-process" data-id={id}>
      <header>
        <p className="a-kicker">{u(loops ? 'cycleLong' : 'finiteLong')}</p>
        <h2 id="atlas-process">{processName(id)}</h2>
        <button type="button" className="a-icon" aria-label={u('closeProcess')} title={u('closeProcess')} onClick={s.closeProcess}><Icon name="close" /></button>
      </header>
      {!here && <p className="a-note">{u('elsewhere')} <button type="button" className="a-link" onClick={s.returnToProcess}>{u('returnToProcess')}</button></p>}
      {w.pendingRestart.length > 0 && <p className="a-note a-warn" role="status">{u('pending', { n: pendingText(w) })} <button type="button" className="a-btn" onClick={s.restart}><Icon name="restart" />{u('restartNow')}</button></p>}
      {st && (
        <div className="a-stage" data-testid="atlas-stage" data-stage={m.stage}>
          <p className="a-stage-n">{u('stageOf', { i: m.stage + 1, n: stages.length })}</p>
          <h3>{st.n}</h3>
          <p>{st.d}</p>
        </div>
      )}
      {actor && actor.process === id && <ActorFacts id={actor.id} button={false} />}
      {d.actions && <div className="a-tools">{d.actions.map((a) => <button key={a} type="button" className="a-btn a-primary" data-action={a} onClick={() => s.command({ type: 'action', id: a })}>{t(`atlas.action.${a}`)}</button>)}</div>}
      <Section title={u('params')} open id="atlas-params">
        {d.params.map((p) => <ParamControl key={p} id={p} value={w.params[p]} def={d.defaults?.[p] ?? paramDef(p)!.def} />)}
        <button type="button" className="a-btn" onClick={() => s.command({ type: 'resetParams' })}>{u('restoreAll')}</button>
      </Section>
      <Section title={u('readings')} open={!d.fixed?.stops} id="atlas-readings">
        <table className="a-table"><tbody>{readings.map((r) => <tr key={r.id} data-obs={r.id} data-valid={r.valid}><th scope="row">{obsName(r.id)}</th><td>{readingText(r)}</td></tr>)}</tbody></table>
      </Section>
      {d.plot && d.plot.length > 0 && <Section title={u('plot')}><Plot series={s.runtime.series} /></Section>}
      <Section title={u('stages')}>
        <ol className="a-stages">{stages.map((x, i) => <li key={i} aria-current={i === m.stage ? 'step' : undefined}><b>{x.n}.</b> {x.d}</li>)}</ol>
      </Section>
      <Section title={u('science')}>
        <p>{t(`atlas.process.${id}.d`)}</p>
        <p className="a-hint">{u('modelNote')}</p>
        <h3>{u('sources')}</h3>
        <ul className="a-sources">{d.sources.map((x) => <li key={x}><a href={SOURCES[x]} target="_blank" rel="noreferrer">{t(`atlas.source.${x}`)}</a></li>)}</ul>
      </Section>
      <Section title={u('compare')}>
        <p className="a-hint">{u('compareHint')}</p>
        <div className="a-tools">
          <button type="button" className="a-btn" aria-pressed={!!cmp.a} onClick={() => s.keepState('a')}>{u('keepA')}</button>
          <button type="button" className="a-btn" aria-pressed={!!cmp.b} onClick={() => s.keepState('b')}>{u('keepB')}</button>
          <button type="button" className="a-btn a-primary" disabled={!cmp.a || !cmp.b} onClick={() => s.set({ dialog: 'compare' })}><Icon name="compare" />{u('seeCompare')}</button>
        </div>
      </Section>
    </section>
  );
}

function SceneCard() {
  const sceneId = useAtlas((s) => s.sceneId);
  const sessionId = useAtlas((s) => s.sessionId);
  const open = useAtlas((s) => s.openProcess);
  const d = SCENES[sceneId];
  const here = SESSIONS[sessionId].processIds.filter((p) => PROCESSES[p].scene === sceneId || PROCESSES[p].legs?.includes(sceneId));
  const enters = Object.entries(d.enter);
  const [all, setAll] = useState(false);
  const list = here.length ? here : SESSIONS[sessionId].processIds;
  return (
    <section className="a-card" aria-labelledby="atlas-scene" data-testid="atlas-scene">
      <header>
        <p className="a-kicker">{t(`atlas.scale.${d.scale}`)} · {d.size > 0 ? u('width', { v: lengthText(niceLength(d.size)) }) : u('noScale')}</p>
        <h2 id="atlas-scene">{sceneName(sceneId)}</h2>
      </header>
      <p>{t(`atlas.scene.${sceneId}.d`)}</p>
      <p className="a-hint">{t(`atlas.fidelity.${d.fidelity}`)}. {u('structures', { n: num(partsOf(sceneId).length) })}</p>
      {enters.length > 0 && <div className="a-rel"><h3>{u('goInside')}</h3><ul>{enters.map(([p, to]) => <li key={p}><button type="button" className="a-link" onClick={() => useAtlas.getState().enter(p)}><Icon name="enter" />{sceneName(to)}</button></li>)}</ul></div>}
      <div className="a-rel">
        <h3>{u(here.length ? 'processesHere' : 'processesSession')}</h3>
        <ul>{(all ? list : list.slice(0, 7)).map((p) => <li key={p}><button type="button" className="a-link" onClick={() => open(p)}><Icon name="play" />{processName(p)}</button></li>)}</ul>
        {list.length > 7 && !all && <button type="button" className="a-link" onClick={() => setAll(true)}>{u('showAll', { n: list.length })}</button>}
      </div>
    </section>
  );
}

export function InfoPanel() {
  const selected = useAtlas((s) => s.selected);
  const sceneId = useAtlas((s) => s.sceneId);
  const processId = useAtlas((s) => s.world.processId);
  return (
    <aside className="a-right" aria-label={u('info')}>
      <div className="a-scroll" tabIndex={-1}>
        {selected && partsOf(sceneId).includes(selected) && <PartCard id={selected} />}
        {processId && <ProcessCard id={processId} />}
        {(!processId || !selected) && <SceneCard />}
      </div>
    </aside>
  );
}
