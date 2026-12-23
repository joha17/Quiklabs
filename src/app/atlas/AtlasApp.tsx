/**
 * Atlas del cuerpo humano: portada de once sesiones y visor. Exploración libre, sin entregas ni notas. Se usa dentro de
 * Quiklabs (`#atlas`, `#afh01`…) y también solo (`atlas.html`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AtlasId } from '../../labs/registry';
import { ActionPanel } from './ActionPanel';
import { AtlasCanvas } from './AtlasCanvas';
import { startDemo } from './demo/director';
import { Dialogs } from './Dialogs';
import { Hud } from './Hud';
import { Icon } from './Icon';
import { isNarrow } from './layout';
import { InfoPanel } from './InfoPanel';
import { LeftPanel } from './LeftPanel';
import { PlaybackControls } from './PlaybackControls';
import { SessionSelector } from './SessionSelector';
import { useAtlas } from './store';
import { u } from './texts';
import './atlas.css';

export interface AtlasAppProps {
  /** Sesión de la dirección; `null` muestra la portada. */
  session: AtlasId | null;
  navigate: (id: AtlasId | null) => void;
  onExit?: () => void;
}

export function AtlasApp({ session, navigate, onExit }: AtlasAppProps) {
  const theme = useAtlas((s) => s.settings.theme);
  /** Proceso pedido desde la portada, que se abre al entrar en su sesión. */
  const pending = useRef<string | null>(null);
  return (
    <div className="atlas" data-atlas-theme={theme}>
      {session ? <Explorer key="explorer" session={session} pending={pending} navigate={navigate} onExit={onExit} />
        : <SessionSelector onOpen={navigate} onProcess={(id, p) => { pending.current = p; navigate(id); }} onExit={onExit} />}
    </div>
  );
}
export default AtlasApp;

function Explorer({ session, pending, navigate, onExit }: AtlasAppProps & { session: AtlasId; pending: React.RefObject<string | null> }) {
  const left = useAtlas((s) => s.left);
  const right = useAtlas((s) => s.right);
  const demo = useAtlas((s) => s.demo);
  const announcement = useAtlas((s) => s.announcement);
  const current = useAtlas((s) => s.sessionId);
  const entered = useRef<AtlasId | null>(null);
  const stopDemo = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);

  // La dirección manda al entrar; después, cambiar de sesión desde un proceso actualiza la dirección.
  useEffect(() => {
    const s = useAtlas.getState();
    if (entered.current !== session && !(entered.current && s.sessionId === session)) {
      s.enterSession(session);
      if (pending.current) s.openProcess(pending.current);
      pending.current = null;
      if (isNarrow()) s.set({ left: false, right: false });
    }
    entered.current = session;
    setReady(true);
  }, [session, pending]);
  useEffect(() => {
    // `current` puede ser la del dibujo anterior: vale la de la tienda.
    const now = useAtlas.getState().sessionId;
    if (entered.current && now !== entered.current) navigate(now);
  }, [current, navigate]);

  // Reloj: solo avanza con la pestaña visible.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = (now - last) / 1000;
      last = now;
      useAtlas.getState().frame(Math.max(0, dt));
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Guardar: poco después de cada cambio y al salir.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => useAtlas.getState().save();
    const off = useAtlas.subscribe((s, p) => {
      if (s.world === p.world && s.sceneId === p.sceneId && s.selected === p.selected && s.hidden === p.hidden && s.cut === p.cut && s.explode === p.explode) return;
      timer ??= setTimeout(() => { timer = undefined; save(); }, 1500);
    });
    const hide = () => { if (document.hidden) save(); };
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', hide);
    return () => {
      off();
      clearTimeout(timer);
      save();
      useAtlas.getState().send({ type: 'PAUSE' });
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);

  useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => useAtlas.getState().set({ systemReduced: m.matches });
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);

  const endDemo = useCallback(() => { stopDemo.current?.(); stopDemo.current = null; }, []);
  useEffect(() => endDemo, [endDemo]);
  const toggleDemo = () => {
    if (useAtlas.getState().demo) endDemo();
    else stopDemo.current = startDemo();
  };
  useEffect(() => {
    if (!demo) return;
    const stop = (e: Event) => { if (!(e.target as HTMLElement)?.closest?.('[data-demo]')) endDemo(); };
    window.addEventListener('keydown', stop, true);
    return () => window.removeEventListener('keydown', stop, true);
  }, [demo, endDemo]);

  // Esc cierra lo más reciente: diálogos (los maneja Modal), paneles en pantallas estrechas o la selección.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useAtlas.getState();
      if (e.key !== 'Escape' || s.dialog) return;
      if (isNarrow() && (s.left || s.right)) s.set({ left: false, right: false });
      else if (s.isolated) s.isolate(null);
      else if (s.selected) s.select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const menu = () => { endDemo(); useAtlas.getState().save(); navigate(null); };
  return (
    <div className={`a-shell${left ? '' : ' no-left'}${right ? '' : ' no-right'}`} data-testid="atlas-shell" onPointerDownCapture={(e) => { if (demo && !(e.target as HTMLElement).closest('[data-demo]')) endDemo(); }}>
      <Hud onMenu={menu} demo={toggleDemo} />
      {left && <LeftPanel />}
      <main className="a-center" aria-label={u('viewer')}>
        {ready && <AtlasCanvas onGesture={() => { if (useAtlas.getState().demo) endDemo(); }} />}
        <ActionPanel />
        {demo && <p className="a-caption" data-demo>{u('demoStep', { i: demo.step, n: demo.total })} <b>{demo.caption}</b> <button type="button" className="a-btn" onClick={endDemo}><Icon name="stop" />{u('demoStop')}</button></p>}
        <Toasts />
      </main>
      {right && <InfoPanel />}
      <PlaybackControls />
      <div className="sr-only" aria-live="polite" data-testid="atlas-live">{announcement}</div>
      <Dialogs onLeave={() => { endDemo(); useAtlas.getState().set({ dialog: null }); useAtlas.getState().save(); if (onExit) onExit(); else navigate(null); }} />
    </div>
  );
}

function Toasts() {
  const toasts = useAtlas((s) => s.toasts);
  return <div className="a-toasts" role="status">{toasts.map((x) => <ToastItem key={x.id} id={x.id} level={x.level} text={x.text} />)}</div>;
}
function ToastItem({ id, level, text }: { id: number; level: string; text: string }) {
  useEffect(() => {
    const h = setTimeout(() => useAtlas.getState().dismiss(id), 5000);
    return () => clearTimeout(h);
  }, [id]);
  return <p className={`a-toast a-${level}`}>{text}</p>;
}
