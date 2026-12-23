/** Portada del atlas: las once sesiones y los cinco recorridos que cruzan sistemas. */
import { useState } from 'react';
import { MENU, PROCESSES } from '../../atlas/processes';
import { SESSIONS, SESSION_IDS } from '../../atlas/sessions';
import type { AtlasId } from '../../labs/registry';
import { t } from '../i18n';
import { Icon } from './Icon';
import { loadVisit, sessionKey } from './persistence';
import { processName, sceneName, u } from './texts';

const ART = import.meta.glob<string>('./art/*.webp', { eager: true, import: 'default' });
const art = (id: string) => ART[`./art/${id}.webp`];
const saved = (id: AtlasId): string | null => {
  try {
    if (!localStorage.getItem(sessionKey(id))) return null;
  } catch { return null; }
  const v = loadVisit(id).visit;
  if (!v || (!v.world.processId && v.sceneId === SESSIONS[id].rootSceneId)) return null;
  return v.world.processId ? processName(v.world.processId) : sceneName(v.sceneId);
};

export function SessionSelector({ onOpen, onProcess, onExit }: { onOpen: (id: AtlasId) => void; onProcess: (id: AtlasId, process: string) => void; onExit?: () => void }) {
  const [resume] = useState(() => Object.fromEntries(SESSION_IDS.map((id) => [id, saved(id)])));
  const cross = MENU.find((g) => g.group === 'integration')!.items;
  return (
    <main className="a-home">
      <header>
        {onExit && <button type="button" className="a-btn" onClick={onExit}><Icon name="back" />{u('exit')}</button>}
        <h1>{u('title')}</h1>
        <p>{u('lead')}</p>
      </header>
      <ul className="a-cards" aria-label={u('sessions')} data-testid="atlas-sessions">
        {SESSION_IDS.map((id) => (
          <li key={id}>
            <button type="button" className="a-cardbtn" data-session={id} onClick={() => onOpen(id)}>
              <span className="a-art">{art(id) && <img src={art(id)} alt="" loading="lazy" decoding="async" />}</span>
              <span className="a-cardtext">
                <small>{SESSIONS[id].code}</small>
                <b>{t(`atlas.session.${id}.n`)}</b>
                <span>{t(`atlas.session.${id}.d`)}</span>
                <span className="a-cardmeta">{u('cardMeta', { v: SESSIONS[id].structureIds.length, p: SESSIONS[id].processIds.length })}</span>
                {resume[id] && <span className="a-chip">{u('continueIn', { n: resume[id] })}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <section className="a-cross-list" aria-labelledby="atlas-cross">
        <h2 id="atlas-cross">{u('crossTitle')}</h2>
        <ul>
          {cross.map((p) => (
            <li key={p}><button type="button" className="a-item" onClick={() => onProcess(PROCESSES[p].sessions[0], p)}><span className="a-item-name"><Icon name="play" />{processName(p)}</span><span className="a-item-sub">{t(`atlas.process.${p}.d`)}</span></button></li>
          ))}
        </ul>
      </section>
      <p className="a-hint a-legal">{u('disclaimer')}</p>
    </main>
  );
}
