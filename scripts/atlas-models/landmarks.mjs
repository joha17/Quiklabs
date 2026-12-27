/**
 * Deformación que lleva las formas propias del atlas al cuerpo real: placas delgadas (núcleo |r|) ajustadas a los centros
 * y extremos de las piezas que existen en los dos. La usan los nervios, la linfa y las glándulas que no vienen en la colección.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';

export function landmarks(OUT) {
  const js = buildSync({ entryPoints: ['src/atlas/anatomy.ts'], bundle: true, format: 'esm', write: false, platform: 'node' }).outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`).then(({ ORGANS, TUBES }) => {
    const real = {};
    for (const p of ['bones', 'muscles', 'vessels', 'brain', 'viscera']) {
      const b = readFileSync(new URL(`${p}.bin`, OUT));
      const h = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString());
      for (const id in h) real[id] = Array.from({ length: h[id].hit.length / 6 }, (_, i) => h[id].hit.slice(i * 6, i * 6 + 6)).map((v) => ({ lo: [0, 1, 2].map((a) => v[a] - v[a + 3]), hi: [0, 1, 2].map((a) => v[a] + v[a + 3]) }));
    }
    const boxOf = (v) => (v.k === 'cap' ? { lo: [0, 1, 2].map((a) => Math.min(v.a[a] - v.ra, v.b[a] - v.rb)), hi: [0, 1, 2].map((a) => Math.max(v.a[a] + v.ra, v.b[a] + v.rb)) } : { lo: v.c.map((c, a) => c - v.r[a]), hi: v.c.map((c, a) => c + v.r[a]) });
    const join = (l) => (l.length ? { lo: [0, 1, 2].map((a) => Math.min(...l.map((b) => b.lo[a]))), hi: [0, 1, 2].map((a) => Math.max(...l.map((b) => b.hi[a]))) } : null);
    const old = Object.fromEntries(ORGANS.map((o) => [o.id, o.add.map(boxOf)]));
    for (const t of TUBES) old[t.id] = t.list.flatMap((l) => l.pts.map((c) => boxOf({ k: 'ell', c, r: [l.r, l.r, l.r] })));
    const pairs = [];
    const mid = (b) => b.lo.map((x, a) => (x + b.hi[a]) / 2);
    const PAIRED = ['clavicles', 'scapulae', 'humeri', 'radii', 'ulnae', 'handBones', 'pelvisBone', 'femora', 'patellae', 'tibiae', 'fibulae', 'footBones', 'kidneys', 'eyes', 'adrenals'];
    const LONG = ['humeri', 'radii', 'ulnae', 'femora', 'tibiae', 'fibulae', 'handBones', 'lumbar', 'thoracicV', 'cervical', 'sternum', 'aorta', 'trachea'];
    const put = (id, a, b) => {
      if (!a || !b) return;
      pairs.push([mid(a), mid(b)]);
      if (!LONG.includes(id)) return;
      // Extremos: centro de lo que hay en el 12 % superior e inferior.
      for (const top of [true, false]) {
        const end = (list, box) => { const h = box.hi[1] - box.lo[1]; return join(list.filter((v) => (top ? v.hi[1] > box.hi[1] - h * 0.12 : v.lo[1] < box.lo[1] + h * 0.12))); };
        const side = (list, box) => list.filter((v) => mid(v)[0] >= box.lo[0] - 0.01 && mid(v)[0] <= box.hi[0] + 0.01);
        const [p, q] = [end(side(old[id], a), a), end(side(real[id], b), b)];
        if (p && q) { const [P, Q] = [mid(p), mid(q)]; P[1] = top ? a.hi[1] : a.lo[1]; Q[1] = top ? b.hi[1] : b.lo[1]; pairs.push([P, Q]); }
      }
    };
    for (const id of PAIRED) for (const s of [1, -1]) put(id, join(old[id].filter((b) => mid(b)[0] * s > 0)), join(real[id].filter((b) => mid(b)[0] * s > 0)));
    for (const id of ['skull', 'mandible', 'cervical', 'thoracicV', 'lumbar', 'sacrum', 'sternum', 'heart', 'aorta', 'trachea', 'larynx', 'liver', 'stomach', 'spleen', 'bladder', 'brain', 'cerebellum', 'brainstem', 'pituitary', 'thymus', 'pancreas', 'rectum', 'mouth']) put(id, join(old[id]), join(real[id]));
    // Costillas: parrilla lateral, para que la pared del tronco siga al tórax real.
    // Sistema lineal con término afín y algo de suavizado.
    const n = pairs.length;
    const N = n + 4;
    const A = Array.from({ length: N }, () => new Float64Array(N + 3));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) A[i][j] = Math.hypot(...pairs[i][0].map((x, a) => x - pairs[j][0][a]));
      A[i][i] -= 1.5;
      for (let a = 0; a < 4; a++) A[i][n + a] = A[n + a][i] = a ? pairs[i][0][a - 1] : 1;
      for (let a = 0; a < 3; a++) A[i][N + a] = pairs[i][1][a];
    }
    for (let c = 0; c < N; c++) {
      let p = c;
      for (let r = c + 1; r < N; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < N; r++) if (r !== c) { const f = A[r][c] / A[c][c]; if (f) for (let k = c; k < N + 3; k++) A[r][k] -= f * A[c][k]; }
    }
    const r4 = (x) => +x.toPrecision(6);
    const out = { at: pairs.map((p) => p[0].map(r4)), w: A.map((row, i) => [0, 1, 2].map((a) => r4(row[N + a] / row[i]))) };
    writeFileSync(new URL('fit.json', OUT), JSON.stringify(out));
    let e = 0;
    for (const [a, b] of pairs) { const q = apply(out, a); e = Math.max(e, Math.hypot(...q.map((x, k) => x - b[k]))); }
    console.log('fit.json', n, 'referencias, desvío máximo', e.toFixed(2), 'cm');
  });
}
const apply = (f, p) => {
  const n = f.at.length;
  const o = [0, 1, 2].map((a) => f.w[n][a] + p[0] * f.w[n + 1][a] + p[1] * f.w[n + 2][a] + p[2] * f.w[n + 3][a]);
  f.at.forEach((c, i) => { const r = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]); for (let a = 0; a < 3; a++) o[a] += r * f.w[i][a]; });
  return o;
};
