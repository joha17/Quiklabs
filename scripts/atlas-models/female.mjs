/**
 * Piel femenina: parte de la piel neutra del cuerpo de referencia, suaviza el relieve muscular del tronco y los miembros y
 * añade un busto de maniquí sin detalle. Las proporciones (hombros, cintura, pelvis, estatura) las pone el atlas al cargar,
 * con la misma deformación que huesos y órganos: src/engine/atlas/models/female.ts.
 */
import { neighbours } from './lib.mjs';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Alisado con peso por vértice (0 = intacto). */
function soften(m, weight, times) {
  const nb = neighbours(m).map((s) => [...s]);
  const n = nb.length;
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = weight(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
  for (let k = 0; k < times; k++) {
    const old = m.pos.slice();
    for (let i = 0; i < n; i++) if (w[i] > 0) {
      const l = nb[i];
      for (let a = 0; a < 3; a++) { let s = 0; for (const j of l) s += old[j * 3 + a]; m.pos[i * 3 + a] += (s / l.length - old[i * 3 + a]) * w[i] * 0.7; }
    }
  }
}

export function femaleSkin(skin) {
  const m = { pos: skin.pos.slice(), idx: skin.idx.slice() };
  const arm = (x, y) => y < 128 && y > 62 && Math.abs(x) > 16.4 + 3.2 * smooth(110, 90, y);
  // Manos, pies y cabeza conservan su detalle.
  const keep = (x, y) => smooth(9, 16, y) * (1 - smooth(145, 150, y)) * (arm(x, y) ? smooth(86, 94, y) : 1);
  soften(m, keep, 60);
  // Pectorales y abdomen pierden su relieve antes de añadir el busto.
  soften(m, (x, y, z) => (arm(x, y) ? 0 : (smooth(86, 112, y) * (1 - smooth(134, 146, y)) * smooth(-1, 6, z) * (1 - smooth(11, 17, Math.abs(x)))) ** 3), 700);
  for (let i = 0; i < m.pos.length; i += 3) {
    const [x, y, z] = [m.pos[i], m.pos[i + 1], m.pos[i + 2]];
    if (arm(x, y)) continue;
    const s = Math.sign(x) || 1;
    const ax = Math.abs(x);
    const front = smooth(1, 5, z);
    if (front) {
      const u = (ax - 9) / (ax > 9 ? 8 : 7.2);
      const v = (y - 123) / (y > 123 ? 12.5 : 6.4);
      const r = u * u + v * v;
      if (r < 1) {
        const h = 5.2 * (1 - r) ** 1.25 * front;
        m.pos[i] += s * h * 0.12; m.pos[i + 1] -= h * 0.12; m.pos[i + 2] += h;
      }
    }
    // Glúteo y cadera con algo más de volumen.
    const back = smooth(-2, -7, z) * Math.exp(-(((y - 86) / 9) ** 2)) * Math.exp(-(((ax - 8) / 7) ** 2));
    m.pos[i + 2] -= 1.1 * back;
  }
  soften(m, (x, y, z) => (arm(x, y) ? 0 : smooth(108, 112, y) * (1 - smooth(136, 142, y)) * smooth(0, 3, z)), 40);
  return m;
}
