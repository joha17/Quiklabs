/**
 * Esquema 2D para equipos sin WebGL 2: proyecta los volúmenes simples de cada pieza (los mismos con que se eligen y se
 * mueven) con la misma cámara, etiquetas y estado del proceso. Informa lo mismo con menos detalle.
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { Stage } from './Stage';

const MAX_DOTS = 90;

export function AtlasSchematic({ stage, labels }: { stage: Stage; labels: HTMLElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const g = el.getContext('2d')!;
    let raf = 0;
    let last = 0;
    const draw = (now: number) => {
      raf = 0;
      const more = stage.tick(Math.min((now - last) / 1000, 0.05), now);
      last = now;
      paint(g, stage, el.width / Math.max(1, stage.width));
      if (more) ask();
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const off = [stage.attach(el, labels), stage.onInvalidate(ask)];
    const ro = new ResizeObserver(() => {
      const d = Math.min(2, devicePixelRatio || 1);
      el.width = el.clientWidth * d;
      el.height = el.clientHeight * d;
      stage.resize(el.clientWidth, el.clientHeight);
      ask();
    });
    ro.observe(el);
    ask();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); off.forEach((f) => f()); };
  }, [stage, labels]);
  return <canvas ref={ref} data-testid="atlas-2d" style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }} />;
}

interface Shape { z: number; color: string; alpha: number; edge: string; width: number; draw: (g: CanvasRenderingContext2D) => void }

function paint(g: CanvasRenderingContext2D, stage: Stage, dpr: number): void {
  const { atlas, camera, width: w, height: h } = stage;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  if (!atlas.kit) return;
  camera.updateMatrixWorld(true);
  atlas.root.updateMatrixWorld(true);
  const ppu = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
  const q = new THREE.Vector3();
  const view = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const at = (p: readonly number[], world: THREE.Matrix4) => {
    q.set(p[0], p[1], p[2]).applyMatrix4(world);
    const cut = !!atlas.clip && atlas.clip.distanceToPoint(q) < 0;
    view.copy(q).applyMatrix4(camera.matrixWorldInverse);
    const k = ppu / Math.max(1e-6, -view.z);
    return { x: w / 2 + view.x * k, y: h / 2 - view.y * k, z: -view.z, k, cut };
  };
  const shapes: Shape[] = [];
  const v = atlas.view;
  for (const p of atlas.kit.parts.values()) {
    if (!atlas.isVisible(p)) continue;
    const mat = p.materials[0];
    const color = `#${new THREE.Color(mat?.userData.base ?? 0x88a0b8).getHexString()}`;
    const ghost = v.ghosted.has(p.id) || !!mat?.userData.ghost;
    const mark = v.selected === p.id || v.hovered === p.id ? '#4fd8ff' : v.focus.includes(p.id) ? '#ffd27a' : '#1b2430';
    const base = { color, alpha: ghost ? 0.18 : 0.94, edge: mark, width: mark === '#1b2430' ? 1.2 : 3 };
    const scale = p.group.matrixWorld.getMaxScaleOnAxis();
    for (const s of p.hit) {
      if (s.k === 'cap') {
        const a = at(s.a, p.group.matrixWorld);
        const b = at(s.b, p.group.matrixWorld);
        if (a.cut && b.cut) continue;
        shapes.push({ ...base, z: (a.z + b.z) / 2, draw: () => capsule(g, a.x, a.y, s.ra * a.k * scale, b.x, b.y, s.rb * b.k * scale) });
      } else {
        const c = at(s.c, p.group.matrixWorld);
        if (c.cut) continue;
        const r = s.k === 'ell' ? s.r : s.h;
        // Semieje aparente a lo largo de la pantalla: proyección de los tres ejes de la pieza.
        const ext = (ax: 'x' | 'y') => {
          const e = new THREE.Vector3();
          const d = [0, 1, 2].map((i) => e.setFromMatrixColumn(p.group.matrixWorld, i).multiplyScalar(r[i]).transformDirection(camera.matrixWorldInverse)[ax] * r[i] * scale);
          return (s.k === 'ell' ? Math.hypot(...d) : d.reduce((x, y) => x + Math.abs(y), 0)) * c.k;
        };
        const rx = Math.max(0.5, ext('x'));
        const ry = Math.max(0.5, ext('y'));
        shapes.push({ ...base, z: c.z, draw: () => (s.k === 'ell' ? g.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2) : g.roundRect(c.x - rx, c.y - ry, rx * 2, ry * 2, Math.min(rx, ry) * 0.25)) });
      }
    }
    for (const { swarm, r } of p.swarms) {
      const step = Math.max(1, Math.ceil(swarm.n / MAX_DOTS));
      for (let i = 0; i < swarm.n; i += step) {
        swarm.mesh.getMatrixAt(i, m);
        const sc = m.getMaxScaleOnAxis();
        if (sc < 1e-5) continue;
        const c = at([m.elements[12], m.elements[13], m.elements[14]], swarm.mesh.matrixWorld);
        if (c.cut) continue;
        shapes.push({ ...base, width: 0.8, z: c.z, draw: () => g.arc(c.x, c.y, Math.max(1.2, r * sc * c.k), 0, Math.PI * 2) });
      }
    }
  }
  shapes.sort((a, b) => b.z - a.z);
  for (const s of shapes) {
    g.beginPath();
    s.draw(g);
    g.globalAlpha = s.alpha;
    g.fillStyle = s.color;
    g.fill();
    g.globalAlpha = Math.min(1, s.alpha + 0.3);
    g.strokeStyle = s.edge;
    g.lineWidth = s.width;
    g.stroke();
  }
  g.globalAlpha = 1;
}

function capsule(g: CanvasRenderingContext2D, ax: number, ay: number, ra: number, bx: number, by: number, rb: number): void {
  const t = Math.atan2(by - ay, bx - ax);
  const r1 = Math.max(0.6, ra);
  const r2 = Math.max(0.6, rb);
  g.arc(ax, ay, r1, t + Math.PI / 2, t - Math.PI / 2);
  g.arc(bx, by, r2, t - Math.PI / 2, t + Math.PI / 2);
  g.closePath();
}
