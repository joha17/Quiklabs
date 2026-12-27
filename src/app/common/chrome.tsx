/**
 * Piezas de la interfaz minimalista comunes a todos los laboratorios de práctica (Química, Biología y Física).
 *
 * - LabToasts: los avisos informativos no flotan sobre la escena; el último va a una línea de estado en la barra de
 *   acciones, con su registro completo. Sobre la escena solo flota el aviso de seguridad más reciente (advertencia,
 *   alerta o crítico), de a uno.
 * - ModelChip: la nota del modelo científico va como chip pequeño en el HUD en vez de flotar sobre la escena.
 * - SafetySummary: resumen «todo en orden / N pendientes» en la cabecera del panel de seguridad contraído.
 * - NamesToggle: botón de la barra de cámara para ver los nombres de todos los objetos o solo el del apuntado.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { allNameTags, setAllNameTags, subscribeNameTags } from '../../engine/renderers/nameTagMode';

export interface ToastLike {
  id: number;
  level: string;
  text: string;
}

interface LogEntry extends ToastLike {
  at: number;
}

const LOG_MAX = 300;
const icon = (level: string) => (level === 'critical' ? '⛔ ' : level === 'alert' ? '⚠ ' : level === 'warn' ? '• ' : '');

/** Elemento de la interfaz del laboratorio montado fuera de este componente (barra de acciones, HUD). */
function useHost(selector: string, deps: unknown[]): Element | null {
  const [el, setEl] = useState<Element | null>(null);
  useLayoutEffect(() => {
    const found = document.querySelector(selector);
    if (found !== el) setEl(found);
  }, deps);
  return el;
}

function fmtClock(at: number) {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

export function LabToasts(props: { toasts: readonly ToastLike[]; captions: readonly ToastLike[]; onDismiss: (id: number) => void }) {
  const { t } = useTranslation();
  const { toasts, captions, onDismiss } = props;
  const [log, setLog] = useState<LogEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState(false);
  const seen = useRef(new Set<number>());
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const added = toasts.filter((x) => !seen.current.has(x.id));
    if (!added.length) return;
    for (const x of added) seen.current.add(x.id);
    const now = Date.now();
    setLog((prev) => [...prev, ...added.map((x) => ({ id: x.id, level: x.level, text: x.text, at: now }))].slice(-LOG_MAX));
    setFresh(true);
    const h = setTimeout(() => setFresh(false), 4000);
    return () => clearTimeout(h);
  }, [toasts]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = (e: PointerEvent) => { if (panelRef.current && !panelRef.current.parentElement?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const actions = useHost('.lab .actions', [toasts.length, log.length]);
  const floating = toasts.filter((x) => x.level !== 'info');
  const top = floating[floating.length - 1];
  const last = log[log.length - 1];

  const status = (
    <div className={`lab-status${fresh ? ' fresh' : ''}${actions ? '' : ' floating'}`}>
      <span className="lab-status-text" role="status" aria-live="polite">
        {last && <><i className={`lab-status-dot ${last.level}`} aria-hidden="true" />{last.text}</>}
      </span>
      {log.length > 0 && (
        <button className="lab-status-log" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('chrome.log')} ({log.length})
        </button>
      )}
      {open && (
        <div ref={panelRef} className="lab-log" role="dialog" aria-label={t('chrome.logTitle')}>
          <div className="lab-log-head">
            <strong>{t('chrome.logTitle')}</strong>
            <button className="x" aria-label={t('common.close')} onClick={() => setOpen(false)}>×</button>
          </div>
          {log.length === 0 ? (
            <p className="hint">{t('chrome.logEmpty')}</p>
          ) : (
            <ol>
              {[...log].reverse().map((x) => (
                <li key={x.id} className={x.level}>
                  <time>{fmtClock(x.at)}</time>
                  <span>{icon(x.level)}{x.text}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <div className="toasts" aria-live="polite" aria-relevant="additions">
        {top && (
          <div key={top.id} className={`toast ${top.level}`} role={top.level === 'critical' || top.level === 'alert' ? 'alert' : 'status'}>
            <span>{icon(top.level)}{top.text}</span>
            <button className="x" aria-label={t('common.close')} onClick={() => onDismiss(top.id)}>×</button>
          </div>
        )}
      </div>
      <div className="captions" aria-hidden="true">
        {captions.map((c) => <span key={c.id} className="caption">{c.text}</span>)}
      </div>
      {actions ? createPortal(status, actions) : status}
    </>
  );
}

/** Texto corto del chip: lo que va antes de «:» o de un paréntesis («Realista: tolerancias…» → «Realista»). */
export function shortModelLabel(text: string): string {
  const s = text.split(':')[0].replace(/\s*\(.*$/, '').trim();
  return s || text;
}

export function ModelChip(props: { children: string }) {
  const hud = useHost('.lab .hud', [props.children]);
  const chip = (
    <span className="model-chip" role="note" title={props.children} aria-label={props.children}>
      {shortModelLabel(props.children)}
    </span>
  );
  return hud ? createPortal(chip, hud) : null;
}

/** Cuenta los indicadores pendientes del panel de seguridad que lo contiene (clases pending/bad de sus <dd>). */
export function SafetySummary() {
  const { t } = useTranslation();
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  useLayoutEffect(() => {
    const panel = ref.current?.closest('.p3-safety');
    const c = panel ? panel.querySelectorAll('dd.pending, dd.bad').length : 0;
    if (c !== n) setN(c);
  });
  return (
    <span ref={ref} className={`safety-sum ${n ? 'pending' : 'ok'}`}>
      {n ? `▲ ${t('chrome.safetyPending', { count: n })}` : `● ${t('chrome.safetyOk')}`}
    </span>
  );
}

export function useAllNameTags(): boolean {
  return useSyncExternalStore(subscribeNameTags, allNameTags, allNameTags);
}

export function NamesToggle() {
  const { t } = useTranslation();
  const all = useAllNameTags();
  const label = all ? t('chrome.namesHover') : t('chrome.namesAll');
  return (
    <button className="btn small names-toggle" aria-pressed={all} aria-label={label} title={label} onClick={() => setAllNameTags(!all)}>
      🏷
    </button>
  );
}
