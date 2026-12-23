/** Barra superior: sesión, ruta de escala, volver, cuerpo completo, ayuda y ajustes. */
import { SESSIONS, pathTo } from '../../atlas/sessions';
import { SCENES } from '../../atlas/structures';
import { t } from '../i18n';
import { Icon } from './Icon';
import { useAtlas } from './store';
import { sceneName, sessionName, u } from './texts';
import { isNarrow } from './layout';
import { useEffect, useRef } from 'react';

export function Hud({ onMenu, demo }: { onMenu: () => void; demo: () => void }) {
  const sessionId = useAtlas((s) => s.sessionId);
  const sceneId = useAtlas((s) => s.sceneId);
  const history = useAtlas((s) => s.history.length);
  const left = useAtlas((s) => s.left);
  const right = useAtlas((s) => s.right);
  const running = useAtlas((s) => !!s.demo);
  const { back, toBody, openScene, set } = useAtlas.getState();
  const path = pathTo(sessionId, sceneId);
  // Si la ruta no cabe, se ve el final: dónde está ahora.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => { nav.current?.scrollTo({ left: nav.current.scrollWidth }); }, [sceneId, sessionId]);
  return (
    <header className="a-top">
      <button type="button" className="a-session" onClick={onMenu} aria-label={u('changeSession', { n: sessionName(sessionId) })}>
        <Icon name="menu" /><span><small>{SESSIONS[sessionId].code}</small>{sessionName(sessionId)}</span>
      </button>
      <button type="button" className="a-btn" disabled={!history} onClick={back} title={u('back')} aria-label={u('back')}><Icon name="back" /><span>{u('backShort')}</span></button>
      <nav ref={nav} className="a-path" aria-label={u('path')} data-testid="atlas-path">
        <ol>
          {path.map((id, i) => (
            <li key={id}>
              {i < path.length - 1 ? (
                <button type="button" onClick={() => openScene(id, { direction: 'out' })}><small>{t(`atlas.scale.${SCENES[id].scale}`)}</small>{sceneName(id)}</button>
              ) : (
                <span aria-current="location"><small>{t(`atlas.scale.${SCENES[id].scale}`)}</small>{sceneName(id)}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="a-top-end">
        <button type="button" className="a-btn" disabled={path.length === 1} onClick={toBody} aria-label={u('toBody')} title={u('toBody')}><Icon name="body" /><span>{u('toBody')}</span></button>
        <button type="button" className="a-btn" aria-pressed={running} onClick={demo} aria-label={u(running ? 'demoStop' : 'demo')} title={u(running ? 'demoStop' : 'demo')}><Icon name={running ? 'stop' : 'tour'} /><span>{u(running ? 'demoStop' : 'demo')}</span></button>
        <button type="button" className="a-icon" aria-label={u('help')} title={u('help')} onClick={() => set({ dialog: 'help' })}><Icon name="help" /></button>
        <button type="button" className="a-icon" aria-label={u('settings')} title={u('settings')} onClick={() => set({ dialog: 'settings' })}><Icon name="settings" /></button>
        <button type="button" className="a-icon a-only-narrow" aria-label={u('explore')} aria-expanded={left} onClick={() => set({ left: !left, right: false })}><Icon name="search" /></button>
        <button type="button" className="a-icon" aria-label={u(right ? 'hideInfo' : 'showInfo')} aria-expanded={right} title={u(right ? 'hideInfo' : 'showInfo')} onClick={() => set(right ? { right: false } : isNarrow() ? { right: true, left: false } : { right: true })}><Icon name="info" /></button>
      </div>
    </header>
  );
}
