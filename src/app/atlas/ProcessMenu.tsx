/** Menú de procesos por grupos, actores moleculares por familia y marcadores. */
import { useEffect, useState } from 'react';
import { ACTORS, FAMILIES } from '../../atlas/actors';
import { MENU, PROCESSES } from '../../atlas/processes';
import { SESSIONS } from '../../atlas/sessions';
import { MODELS } from '../../simulation/atlas-models';
import { t } from '../i18n';
import { Icon } from './Icon';
import { useAtlas } from './store';
import { actorName, processName, sceneName, u } from './texts';

export function ProcessMenu() {
  const sessionId = useAtlas((s) => s.sessionId);
  const active = useAtlas((s) => s.world.processId);
  const own = SESSIONS[sessionId].group;
  const [open, setOpen] = useState<Record<string, boolean>>({ [own]: true });
  useEffect(() => setOpen((o) => ({ ...o, [own]: true })), [own]);
  // El grupo de la sesión va primero.
  const groups = [...MENU].sort((a, b) => Number(b.group === own) - Number(a.group === own));
  return (
    <div className="a-menu" data-testid="atlas-menu">
      {groups.map((g) => (
        <section key={g.group} className="a-group">
          <h3>
            <button type="button" aria-expanded={!!open[g.group]} onClick={() => setOpen((o) => ({ ...o, [g.group]: !o[g.group] }))}>
              <span className={`a-twist${open[g.group] ? ' is-open' : ''}`}><Icon name="chevron" /></span>
              {t(`atlas.group.${g.group}`)}
              <span className="a-count">{g.items.length}</span>
            </button>
          </h3>
          {open[g.group] && (
            <ul>
              {g.items.map((id) => (
                <li key={id}>
                  <button type="button" className={`a-item${active === id ? ' is-on' : ''}`} aria-current={active === id ? 'true' : undefined} data-process={id} onClick={() => useAtlas.getState().openProcess(id)}>
                    <span className="a-item-name">{processName(id)}</span>
                    <span className="a-item-sub">{sceneName(PROCESSES[id].legs?.[0] ?? PROCESSES[id].scene)} · {u(MODELS[PROCESSES[id].model].loops ? 'cycle' : 'finite')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

export function ActorMenu() {
  const [open, setOpen] = useState<Record<string, boolean>>({ glycolysis: true });
  const actorId = useAtlas((s) => s.actorId);
  return (
    <div className="a-menu" data-testid="atlas-actors">
      <p className="a-hint">{u('actorsHint')}</p>
      {FAMILIES.map((f) => {
        const list = ACTORS.filter((a) => a.family === f);
        return (
          <section key={f} className="a-group">
            <h3>
              <button type="button" aria-expanded={!!open[f]} onClick={() => setOpen((o) => ({ ...o, [f]: !o[f] }))}>
                <span className={`a-twist${open[f] ? ' is-open' : ''}`}><Icon name="chevron" /></span>
                {t(`atlas.family.${f}`)}
                <span className="a-count">{list.length}</span>
              </button>
            </h3>
            {open[f] && (
              <ul>
                {list.map((a) => (
                  <li key={a.id}>
                    <button type="button" className={`a-item${actorId === a.id ? ' is-on' : ''}`} aria-current={actorId === a.id ? 'true' : undefined} data-actor={a.id} onClick={() => useAtlas.getState().openActor(a)}>
                      <span className="a-item-name">{actorName(a)}</span>
                      <span className="a-item-sub">{t(`atlas.cls.${a.cls}`)} · {t(`atlas.actor.${a.id}.comp`)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function BookmarkList() {
  const list = useAtlas((s) => s.bookmarks);
  const { addBookmark, openBookmark, removeBookmark } = useAtlas.getState();
  return (
    <div className="a-menu">
      <p className="a-hint">{u('bookmarksHint')}</p>
      <button type="button" className="a-btn a-wide" onClick={() => addBookmark()}><Icon name="bookmark" />{u('addBookmark')}</button>
      {list.length === 0 ? <p className="a-empty">{u('noBookmarks')}</p> : (
        <ul className="a-marks">
          {list.map((b) => (
            <li key={b.id}>
              <button type="button" className="a-item" onClick={() => openBookmark(b.id)}>
                <span className="a-item-name">{b.name}</span>
                <span className="a-item-sub">{SESSIONS[b.visit.sessionId].code}</span>
              </button>
              <button type="button" className="a-icon" aria-label={u('removeBookmark', { n: b.name })} onClick={() => removeBookmark(b.id)}><Icon name="close" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
