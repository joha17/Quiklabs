/** Árbol de vistas de la sesión. La vista abierta muestra también sus piezas. Teclado: flechas, Inicio, Fin, Intro. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { parentOf, sessionTree, type TreeNode } from '../../atlas/sessions';
import { SCENES, partsOf } from '../../atlas/structures';
import { t } from '../i18n';
import { Icon } from './Icon';
import { useAtlas } from './store';
import { partName, sceneName, u } from './texts';

interface Row { key: string; kind: 'scene' | 'part'; id: string; level: number; parent: string | null; open?: boolean; pos: number; size: number }

export function StructureTree() {
  const sessionId = useAtlas((s) => s.sessionId);
  const sceneId = useAtlas((s) => s.sceneId);
  const selected = useAtlas((s) => s.selected);
  const hidden = useAtlas((s) => s.hidden);
  const { openScene, select, enter } = useAtlas.getState();
  const tree = useMemo(() => sessionTree(sessionId), [sessionId]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [active, setActive] = useState<string>(`s:${sceneId}`);
  const ref = useRef<HTMLUListElement>(null);

  // Al cambiar de vista se abre el camino hasta ella.
  useEffect(() => {
    setOpen((o) => {
      const n = { ...o, [sceneId]: true };
      for (let p = parentOf(sessionId, sceneId); p; p = parentOf(sessionId, p)) {
        if (n[p]) break;
        n[p] = true;
      }
      return n;
    });
    setActive(`s:${sceneId}`);
  }, [sceneId, sessionId]);

  const rows = useMemo(() => {
    const out: Row[] = [];
    const walk = (n: TreeNode, level: number, parent: string | null, pos: number, size: number) => {
      const key = `s:${n.id}`;
      const parts = n.id === sceneId ? [...partsOf(n.id)].sort((a, b) => partName(a).localeCompare(partName(b), 'es')) : [];
      const total = parts.length + n.children.length;
      const isOpen = !!open[n.id];
      out.push({ key, kind: 'scene', id: n.id, level, parent, open: total ? isOpen : undefined, pos, size });
      if (!isOpen) return;
      n.children.forEach((c, i) => walk(c, level + 1, key, i + 1, total));
      parts.forEach((p, i) => out.push({ key: `p:${p}`, kind: 'part', id: p, level: level + 1, parent: key, pos: n.children.length + i + 1, size: total }));
    };
    walk(tree, 1, null, 1, 1);
    return out;
  }, [tree, open, sceneId]);

  const current = rows.some((r) => r.key === active) ? active : (rows[0]?.key ?? '');
  const go = (key: string | undefined) => {
    if (!key) return;
    setActive(key);
    ref.current?.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus();
  };
  const act = (r: Row) => {
    setActive(r.key);
    if (r.kind === 'part') select(r.id);
    else if (r.id === sceneId) setOpen((o) => ({ ...o, [r.id]: !o[r.id] }));
    else openScene(r.id, { direction: parentOf(sessionId, r.id) === sceneId ? 'in' : 'jump' });
  };
  const onKey = (e: React.KeyboardEvent) => {
    const i = rows.findIndex((r) => r.key === current);
    const r = rows[i];
    if (!r) return;
    const k = e.key;
    if (k === 'ArrowDown') go(rows[i + 1]?.key);
    else if (k === 'ArrowUp') go(rows[i - 1]?.key);
    else if (k === 'Home') go(rows[0].key);
    else if (k === 'End') go(rows[rows.length - 1].key);
    else if (k === 'ArrowRight') {
      if (r.kind === 'part') { if (SCENES[sceneId].enter[r.id]) enter(r.id); }
      else if (r.open === false) setOpen((o) => ({ ...o, [r.id]: true }));
      else go(rows[i + 1]?.key);
    } else if (k === 'ArrowLeft') {
      if (r.open) setOpen((o) => ({ ...o, [r.id]: false }));
      else if (r.parent) go(r.parent);
    } else if (k === 'Enter' || k === ' ') act(r);
    else if (/^\p{L}$/u.test(k) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const name = (x: Row) => (x.kind === 'part' ? partName(x.id) : sceneName(x.id)).toLowerCase();
      go([...rows.slice(i + 1), ...rows.slice(0, i)].find((x) => name(x).startsWith(k.toLowerCase()))?.key);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <ul className="a-tree" role="tree" aria-label={u('tree')} ref={ref} onKeyDown={onKey} data-testid="atlas-tree">
      {rows.map((r) => {
        const isSel = r.kind === 'part' ? selected === r.id : sceneId === r.id;
        const into = r.kind === 'part' ? SCENES[sceneId].enter[r.id] : undefined;
        return (
          <li
            key={r.key} data-key={r.key} role="treeitem" aria-level={r.level} aria-posinset={r.pos} aria-setsize={r.size} aria-expanded={r.open} aria-selected={isSel}
            tabIndex={r.key === current ? 0 : -1} className={`a-node a-${r.kind}${isSel ? ' is-on' : ''}${r.kind === 'part' && hidden.includes(r.id) ? ' is-hidden' : ''}`}
            style={{ paddingInlineStart: `${0.35 + (r.level - 1) * 0.85}rem` }}
            onClick={() => act(r)} onDoubleClick={() => into && enter(r.id)}
          >
            {r.kind === 'scene' ? <span className={`a-twist${r.open ? ' is-open' : ''}${r.open === undefined ? ' is-leaf' : ''}`}><Icon name="chevron" /></span> : <span className="a-dot" />}
            <span className="a-node-name">{r.kind === 'part' ? partName(r.id) : sceneName(r.id)}</span>
            {r.kind === 'scene' && <span className="a-node-scale">{t(`atlas.scale.${SCENES[r.id].scale}`)}</span>}
            {into && <span className="a-node-into" title={u('entersTo', { n: sceneName(into) })}><Icon name="enter" /><span className="sr-only">{u('entersTo', { n: sceneName(into) })}</span></span>}
          </li>
        );
      })}
    </ul>
  );
}
