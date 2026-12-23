/** Panel izquierdo: búsqueda y pestañas de estructuras, procesos, actores y marcadores. */
import { useMemo, useRef, useState } from 'react';
import { ACTORS } from '../../atlas/actors';
import { SESSIONS } from '../../atlas/sessions';
import { Icon } from './Icon';
import { ActorMenu, BookmarkList, ProcessMenu } from './ProcessMenu';
import { StructureTree } from './StructureTree';
import { useAtlas, type Panel } from './store';
import { homeOfPart, search, u, type Entry } from './texts';

const TABS: Panel[] = ['tree', 'processes', 'actors', 'bookmarks'];

function openEntry(e: Entry) {
  const s = useAtlas.getState();
  if (e.kind === 'process') s.openProcess(e.id);
  else if (e.kind === 'actor') s.openActor(ACTORS.find((a) => a.id === e.id)!);
  else if (e.kind === 'scene') s.openScene(e.id);
  else {
    const home = homeOfPart(e.id, s.sessionId, s.sceneId);
    if (home !== s.sceneId) s.openScene(home);
    s.select(e.id);
  }
}

export function LeftPanel() {
  const panel = useAtlas((s) => s.panel);
  const sessionId = useAtlas((s) => s.sessionId);
  const set = useAtlas((s) => s.set);
  const [q, setQ] = useState('');
  const found = useMemo(() => search(q), [q]);
  const tabs = useRef<HTMLDivElement>(null);
  const onTabs = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = TABS[(TABS.indexOf(panel) + d + TABS.length) % TABS.length];
    set({ panel: n });
    tabs.current?.querySelector<HTMLElement>(`#atlas-tab-${n}`)?.focus();
  };
  return (
    <aside className="a-left" aria-label={u('explore')}>
      <div className="a-search">
        <Icon name="search" />
        <input type="search" value={q} placeholder={u('searchPlaceholder')} aria-label={u('search')} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setQ(''); e.stopPropagation(); } if (e.key === 'Enter' && found[0]) { openEntry(found[0]); setQ(''); } }} />
      </div>
      {q.trim() ? (
        <div className="a-scroll">
          <p className="a-hint" role="status">{found.length ? u('found', { count: found.length }) : u('notFound', { q })}</p>
          <ul className="a-results">
            {found.map((e) => (
              <li key={`${e.kind}:${e.id}`}>
                <button type="button" className="a-item" onClick={() => { openEntry(e); setQ(''); }}>
                  <span className="a-item-name">{e.name}</span>
                  <span className="a-item-sub"><b>{u(`kind.${e.kind}`)}</b>{e.kind === 'scene' ? '' : ` · ${e.sub}`}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div className="a-tabs" role="tablist" aria-label={u('explore')} ref={tabs} onKeyDown={onTabs}>
            {TABS.map((id) => (
              <button key={id} type="button" role="tab" id={`atlas-tab-${id}`} aria-selected={panel === id} aria-controls="atlas-tabpanel" tabIndex={panel === id ? 0 : -1} onClick={() => set({ panel: id })}>{u(`tab.${id}`)}</button>
            ))}
          </div>
          <div className="a-scroll" role="tabpanel" id="atlas-tabpanel" aria-labelledby={`atlas-tab-${panel}`}>
            {panel === 'tree' && <><p className="a-hint">{SESSIONS[sessionId].code} · {u('treeHint')}</p><StructureTree /></>}
            {panel === 'processes' && <ProcessMenu />}
            {panel === 'actors' && <ActorMenu />}
            {panel === 'bookmarks' && <BookmarkList />}
          </div>
        </>
      )}
    </aside>
  );
}
