/**
 * Convierte las colecciones anatómicas en los modelos reducidos que carga el atlas (src/engine/atlas/models/*.bin).
 *
 *   node scripts/atlas-models/build.mjs <carpeta isa_BP3D_4.0_obj_99> <VH_F_United.glb> [paquete,paquete]
 *
 * Fuentes (CC BY 4.0, ver docs/ATLAS_HUMANO.md): BodyParts3D 4.0 y Human Reference Atlas. No se guardan en el repositorio.
 * Cambios respecto a los originales: menos triángulos, otro sistema de ejes, piezas agrupadas y piel neutra.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { GROUPS } from './groups.mjs';
import { ambient, bvhOf, clusters, compact, flip, mapPos, principal, readGlb, readObj, simplify, thickness, volume, weld } from './lib.mjs';
import { derived } from './derived.mjs';
import { organs } from './organs.mjs';

const [, , BP, HRA, only] = process.argv;
const OUT = new URL('../../src/engine/atlas/models/', import.meta.url);
await MeshoptEncoder.ready;

/** BodyParts3D (mm, z arriba, frente −y) → atlas (cm, y arriba, frente +z, pies en 0). */
export const place = (x, y, z) => [x / 10, z / 10 + 7.8, -y / 10 - 9];
const name = (f) => /^# English name : *(.*)$/m.exec(readFileSync(join(BP, f), 'utf8').slice(0, 900))?.[1].trim() ?? '';
const files = readdirSync(BP).filter((f) => /^FJ\w+\.obj$/.test(f)).sort();
const names = new Map(files.map((f) => [f, name(f)]));
// Algunas piezas del lado derecho vienen sin nombre: toman el de su espejo.
for (const [f, n] of names) if (!n) names.set(f, names.get(f.replace('.obj', 'M.obj')) ?? '');
const test = (r, n) => (typeof r === 'function' ? r(n) : r.test(n));

const packs = new Map();
const want = only?.split(',');
const groups = GROUPS.filter((g) => !want || want.includes(g.pack));
const parts = new Map();
const add = (id, pack, m) => {
  const p = parts.get(id);
  if (!p) { parts.set(id, { id, pack, list: [m] }); return; }
  p.list.push(m);
};

/** Une piezas en una malla: el tono y las fibras van por vértice. */
export function join3(list) {
  const nP = list.reduce((s, m) => s + m.pos.length, 0);
  const pos = new Float32Array(nP);
  const mix = new Float32Array(nP / 3);
  const axis = new Float32Array(nP);
  const item = new Uint16Array(nP / 3);
  const idx = [];
  let p = 0;
  list.forEach((m, j) => {
    pos.set(m.pos, p);
    for (let i = 0; i < m.pos.length / 3; i++) { mix[p / 3 + i] = m.mix ? m.mix[i] : m.tone ?? 0; item[p / 3 + i] = j; if (m.axis) axis.set(m.axis.length === 3 ? m.axis : m.axis.subarray(i * 3, i * 3 + 3), p + i * 3); }
    for (const i of m.idx) idx.push(i + p / 3);
    p += m.pos.length;
  });
  return { pos, idx: Uint32Array.from(idx), mix, axis, item };
}

for (const g of groups) {
  const list = files.filter((f) => { const n = names.get(f); return n && test(g.items, n) && !(g.not && g.not.test(n)) && !(g.only && !g.only.test(n)); });
  if (g.skip) continue;
  if (!list.length) throw new Error(`${g.id}: sin piezas`);
  const raw = list.map((f) => {
    const n = names.get(f);
    let m = weld(mapPos(readObj(join(BP, f)), place));
    if (volume(m) < 0) m = flip(m);
    return { ...m, name: n, tone: g.tone === 'a' || g.a?.test(n) ? 0.5 : g.b?.test(n) ? 1 : 0 };
  });
  const before = raw.reduce((s, m) => s + m.idx.length / 3, 0);
  const all = join3(raw);
  all.idx = simplify(all.pos, all.idx, g.tris, 0.05);
  const m = compact(all);
  m.fibres = g.fibres;
  m.names = raw.map((r) => r.name);
  m.ctx = g.ctx;
  m.whole = g.whole;
  m.raw = raw;
  add(g.as ?? g.id, g.pack, m);
  console.log(g.id.padEnd(16), String(list.length).padStart(4), 'piezas', String(before).padStart(7), '→', m.idx.length / 3);
}
/** Mallas originales por nombre, en coordenadas del atlas. */
const raw = (r) => files.filter((f) => names.get(f) && test(r, names.get(f))).map((f) => { let m = weld(mapPos(readObj(join(BP, f)), place)); if (volume(m) < 0) m = flip(m); return Object.assign(m, { name: names.get(f) }); });
let glb = null;
const hra = () => (glb ??= readGlb(HRA));
await derived({ parts, add, want, hra, raw });
if (!want || want.includes('organs')) organs({ add, hra, raw });

// ── Análisis por vértice ──
const ctx = new Map();
for (const p of parts.values()) for (const m of p.list) if (m.ctx && m.ctx !== 'none') ctx.set(m.ctx, [...(ctx.get(m.ctx) ?? []), m]);
if (ctx.has('muscle') && ctx.has('bone')) ctx.get('muscle').push(...ctx.get('bone'));
const REACH = { bone: 2.2, muscle: 2.6, skin: 5, skinF: 5, brain: 1.6, gut: 2.4, lung: 3, heart: 1.8, vessel: 1.2, h: 3, k: 1.5 };
const bvhs = new Map();
for (const p of parts.values()) for (const m of p.list) {
  const c = m.ctx ?? 'none';
  let b = bvhs.get(c);
  if (c === 'none' || !b) { b = bvhOf(c === 'none' ? [m] : ctx.get(c)); bvhs.set(c, b); }
  m.ao = ambient(m, b, REACH[c] ?? 1.6);
  if (m.fibres === true && m.item) {
    const by = new Map();
    m.item.forEach((j, i) => by.set(j, [...(by.get(j) ?? []), i]));
    const th = thickness(m, bvhOf([m]), 3);
    for (const v of by.values()) {
      const e = principal(m.pos, v);
      for (const i of v) {
        m.axis.set(e.v, i * 3);
        if (m.mix[i] > 0) continue;
        // Tendón: extremo delgado del músculo.
        const t = ((m.pos[i * 3] - e.c[0]) * e.v[0] + (m.pos[i * 3 + 1] - e.c[1]) * e.v[1] + (m.pos[i * 3 + 2] - e.c[2]) * e.v[2] - e.lo) / (e.hi - e.lo);
        const end = Math.max(0, 1 - Math.min(t, 1 - t) / 0.26);
        m.mix[i] = 0.5 * Math.min(1, Math.max(0, (end * 1.5 - (th[i] - 0.22) / 0.75)));
      }
    }
  }
}

// ── Empaquetado ──
const u8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
for (const p of parts.values()) {
  const m = p.list.length > 1 ? join3(p.list) : p.list[0];
  if (p.list.length > 1) { m.ao = new Float32Array(p.list.reduce((s, q) => s + q.ao.length, 0)); let k = 0; for (const q of p.list) { m.ao.set(q.ao, k); k += q.ao.length; } }
  const n = m.pos.length / 3;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], m.pos[i]); hi[i % 3] = Math.max(hi[i % 3], m.pos[i]); }
  const step = Math.max(...hi.map((h, a) => h - lo[a])) / 65535;
  // Orden de vértices favorable a la compresión.
  const idx0 = Uint32Array.from(m.idx);
  const [remap, unique] = MeshoptEncoder.reorderMesh(idx0, true, true);
  if (unique !== n) throw new Error(`${p.id}: vértices sueltos`);
  const vb = new Uint8Array(n * 12);
  const dv = new DataView(vb.buffer);
  const pos2 = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = remap[i] * 12;
    for (let a = 0; a < 3; a++) { dv.setUint16(o + a * 2, Math.round((m.pos[i * 3 + a] - lo[a]) / step), true); pos2[remap[i] * 3 + a] = m.pos[i * 3 + a]; }
    vb[o + 6] = u8(m.ao[i]);
    vb[o + 7] = u8(m.mix?.[i] ?? 0);
    for (let a = 0; a < 3; a++) dv.setInt8(o + 8 + a, Math.round((m.axis?.[i * 3 + a] ?? 0) * 127));
  }
  const lods = [idx0];
  // `whole`: láminas finas y encajadas que se rompen al reducirlas más; van iguales en todas las calidades.
  for (const r of [0.62, 0.34]) lods.push(p.list.some((m) => m.whole) ? idx0 : simplify(pos2, idx0, (idx0.length / 3) * r, 0.2, []));
  const pack = packs.get(p.pack) ?? { head: {}, bufs: [], at: 0 };
  packs.set(p.pack, pack);
  const put = (b) => { const at = pack.at; pack.bufs.push(b); pack.at += b.length; const pad = (4 - (b.length % 4)) % 4; if (pad) { pack.bufs.push(new Uint8Array(pad)); pack.at += pad; } return [at, b.length]; };
  pack.head[p.id] = {
    n, lo: lo.map((x) => +x.toFixed(4)), step,
    v: put(MeshoptEncoder.encodeVertexBuffer(vb, n, 12)),
    i: lods.map((l) => [...put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(l.buffer, l.byteOffset, l.byteLength), l.length, 4)), l.length]),
    hit: clusters(m.pos, Math.max(4, Math.min(m.hits ?? 60, Math.round(n / 40)))).flat(),
    ...(p.paths ? { paths: p.paths } : {}),
  };
}
for (const [id, p] of packs) {
  const head = Buffer.from(JSON.stringify(p.head));
  const size = Buffer.alloc(4);
  const pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32);
  size.writeUInt32LE(head.length + pad.length);
  const out = Buffer.concat([size, head, pad, ...p.bufs]);
  writeFileSync(new URL(`${id}.bin`, OUT), out);
  console.log(`${id}.bin`, (out.length / 1024).toFixed(0), 'KB');
}
if (!want) await (await import('./landmarks.mjs')).landmarks(OUT);
