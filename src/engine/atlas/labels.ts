/**
 * Etiquetas de lámina: texto a los lados y una línea hasta la pieza. `layoutLabels` es pura (reparte y separa); la capa
 * solo mueve elementos del DOM. Van con `aria-hidden`: el árbol de estructuras ofrece lo mismo al teclado y al lector.
 */
export interface LabelInput { id: string; text: string; x: number; y: number; rank: number }
export interface LabelBox { id: string; side: 'l' | 'r'; y: number; ax: number; ay: number }

/** Alto de una etiqueta de una línea y ancho de la columna, en píxeles. */
export const ROW = 31;
export const COLUMN = 186;

/**
 * Elige hasta `max` etiquetas por rango, las manda al lado más cercano (equilibrando las columnas) y las separa en
 * vertical sin que se toquen ni se salgan de la vista.
 */
export function layoutLabels(items: LabelInput[], w: number, h: number, max: number, pad = { top: 8, bottom: 8 }): LabelBox[] {
  const perSide = Math.max(1, Math.floor((h - pad.top - pad.bottom) / ROW));
  const inView = items.filter((i) => i.x > -20 && i.x < w + 20 && i.y > -20 && i.y < h + 20);
  const pick = inView.sort((a, b) => b.rank - a.rank || a.id.localeCompare(b.id)).slice(0, Math.min(max, perSide * 2));
  const out: LabelBox[] = [];
  const sorted = [...pick].sort((a, b) => a.x - b.x);
  // El corte entre lados es el centro, salvo que una columna quede con más de lo que le toca.
  let cut = sorted.findIndex((i) => i.x > w / 2);
  if (cut < 0) cut = sorted.length;
  const lim = Math.min(perSide, Math.ceil(sorted.length * 0.65));
  cut = Math.min(Math.max(cut, sorted.length - lim), lim);
  for (const side of ['l', 'r'] as const) {
    const col = (side === 'l' ? sorted.slice(0, cut) : sorted.slice(cut)).sort((a, b) => a.y - b.y);
    const ys = spread(col.map((c) => c.y), ROW, pad.top + ROW / 2, h - pad.bottom - ROW / 2);
    col.forEach((c, i) => out.push({ id: c.id, side, y: ys[i], ax: c.x, ay: c.y }));
  }
  return out;
}

/** Posiciones separadas al menos `gap`, lo más cerca posible de las deseadas (ordenadas) y dentro de [lo, hi]. */
export function spread(want: number[], gap: number, lo: number, hi: number): number[] {
  // Bloques contiguos que se desplazan juntos al promedio de lo que pide cada uno.
  const blocks: Array<{ sum: number; n: number; at: number }> = [];
  for (const y of want) {
    blocks.push({ sum: y, n: 1, at: clamp(y, lo, hi) });
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1];
      const a = blocks[blocks.length - 2];
      if (a.at + a.n * gap <= b.at) break;
      // El primer elemento del bloque unido queda en el promedio de (deseada − su posición dentro del bloque).
      const sum = a.sum + b.sum - a.n * b.n * gap;
      const n = a.n + b.n;
      blocks.splice(-2, 2, { sum, n, at: clamp(sum / n, lo, Math.max(lo, hi - (n - 1) * gap)) });
    }
  }
  return blocks.flatMap((b) => Array.from({ length: b.n }, (_, i) => b.at + i * gap));
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

interface Item { el: HTMLDivElement; line: SVGPolylineElement; dot: SVGCircleElement; y: number; side: 'l' | 'r' }

export class LabelLayer {
  private items = new Map<string, Item>();
  private svg: SVGSVGElement;
  readonly root: HTMLElement;
  constructor(root: HTMLElement, onPick: (id: string) => void) {
    this.root = root;
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    root.append(this.svg);
    root.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-part]')?.dataset.part;
      if (id) onPick(id);
    });
  }

  /** Coloca las etiquetas; las que cambian de sitio se deslizan. `true` si alguna sigue en movimiento. */
  update(boxes: LabelBox[], texts: (id: string) => string, w: number, marks: { selected: string | null; focus: readonly string[] }, instant: boolean): boolean {
    const seen = new Set<string>();
    let moving = false;
    for (const b of boxes) {
      seen.add(b.id);
      let it = this.items.get(b.id);
      if (!it || it.side !== b.side) {
        it?.el.remove();
        it?.line.remove();
        it?.dot.remove();
        const el = document.createElement('div');
        el.className = `al al-${b.side}`;
        el.dataset.part = b.id;
        el.textContent = texts(b.id);
        this.root.append(el);
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('r', '3.2');
        this.svg.append(line, dot);
        it = { el, line, dot, y: b.y, side: b.side };
        this.items.set(b.id, it);
      }
      const d = b.y - it.y;
      if (instant || Math.abs(d) < 0.5) it.y = b.y;
      else { it.y += d * 0.45; moving = true; }
      const cls = `al al-${b.side}${marks.selected === b.id ? ' is-sel' : marks.focus.includes(b.id) ? ' is-focus' : ''}`;
      if (it.el.className !== cls) it.el.className = cls;
      it.el.style.transform = `translateY(${it.y.toFixed(1)}px) translateY(-50%)`;
      const x0 = b.side === 'l' ? it.el.offsetLeft + it.el.offsetWidth + 3 : it.el.offsetLeft - 3;
      const elbow = b.side === 'l' ? Math.min(x0 + 16, b.ax) : Math.max(x0 - 16, b.ax);
      it.line.setAttribute('points', `${x0.toFixed(1)},${it.y.toFixed(1)} ${elbow.toFixed(1)},${it.y.toFixed(1)} ${b.ax.toFixed(1)},${b.ay.toFixed(1)}`);
      it.line.setAttribute('class', cls);
      it.dot.setAttribute('class', cls);
      it.dot.setAttribute('cx', b.ax.toFixed(1));
      it.dot.setAttribute('cy', b.ay.toFixed(1));
    }
    for (const [id, it] of this.items) {
      if (seen.has(id)) continue;
      it.el.remove();
      it.line.remove();
      it.dot.remove();
      this.items.delete(id);
    }
    this.svg.setAttribute('width', String(w));
    return moving;
  }

  dispose(): void {
    this.root.replaceChildren();
    this.items.clear();
  }
}
