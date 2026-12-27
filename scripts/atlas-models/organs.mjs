/**
 * Piezas reales para las vistas de órgano, ya cortadas y en las coordenadas de cada vista: corazón de cuatro cámaras, riñón
 * en corte frontal, fémur abierto, las seis articulaciones, los lóbulos del encéfalo y el estómago abierto.
 * El tono 1 marca la cara del corte.
 */
import * as THREE from 'three';
import { bvhOf, carve, compact, flip, mapPos, neighbours, normals, refine, simplify, subdivide, volume, weld } from './lib.mjs';

const V = (a) => new THREE.Vector3(...a);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const each = (m, f) => { for (let i = 0; i < m.pos.length; i += 3) f(m.pos[i], m.pos[i + 1], m.pos[i + 2], i / 3); };
const centre = (list) => { const c = new THREE.Vector3(); let n = 0; for (const m of list) each(m, (x, y, z) => { c.x += x; c.y += y; c.z += z; n++; }); return c.divideScalar(n); };
const box = (list) => { const b = new THREE.Box3(); const p = new THREE.Vector3(); for (const m of list) each(m, (x, y, z) => b.expandByPoint(p.set(x, y, z))); return b; };
/** Base ortonormal: `y` manda, `x` se ajusta. */
const basis = (y, x) => { const Y = y.clone().normalize(); const X = x.clone().addScaledVector(Y, -x.dot(Y)).normalize(); return { X, Y, Z: new THREE.Vector3().crossVectors(X, Y) }; };
const local = (o, { X, Y, Z }, s = 1) => { const q = new THREE.Vector3(); return (x, y, z) => { q.set(x, y, z).sub(o); return [q.dot(X) * s, q.dot(Y) * s, q.dot(Z) * s]; }; };
const world = { X: V([1, 0, 0]), Y: V([0, 1, 0]), Z: V([0, 0, 1]) };
const to = (list, f) => list.map((m) => { const q = mapPos(m, f); const r = { ...m, pos: Float32Array.from(q.pos) }; return volume(r) < 0 ? flip(r) : r; });
/** Marca con tono 1 los vértices de la cara del corte. */
const face = (m, on) => { m.mix = new Float32Array(m.pos.length / 3); each(m, (x, y, z, i) => { m.mix[i] = on(x, y, z) ? 1 : 0; }); return m; };

export function organs({ add, hra, raw }) {
  const put = (id, m, ctx = 'none', x = {}) => { add(id, 'organs', Object.assign(m, { ctx, ...x })); console.log(id.padEnd(24), m.idx.length / 3); };
  const H = hra();
  const get = (re) => [...H].filter(([k]) => re.test(k)).map(([k, m]) => { let q = weld({ pos: m.pos.map((x) => x * 100), idx: m.idx }, 2e-3); if (volume(q) < 0) q = flip(q); return Object.assign(q, { name: k }); });

  // ── Corazón: plano de las cuatro cámaras (válvulas auriculoventriculares y ápex) ──
  {
    const S = 1.3;
    const mi = centre(get(/^VH_F_mitral_valve$/));
    const tr = centre(get(/^VH_F_tricuspid_valve$/));
    const LV = get(/^VH_F_left_ventricle$/);
    const ap = new THREE.Vector3();
    each(LV[0], (x, y, z) => { const p = V([x, y, z]); if (p.distanceTo(mi) > ap.distanceTo(mi) || !ap.lengthSq()) ap.copy(p); });
    const mid = mi.clone().lerp(tr, 0.5);
    const T = local(mid, basis(mid.clone().sub(ap), mi.clone().sub(tr)), S);
    const L = (re) => to(get(re), T);
    const zc = 0.85 * S;
    const cut = (m) => face(m, (_x, _y, z) => z > zc - 0.06);
    const slice = (list, o = {}) => cut(carve(list, { cell: 0.15, tris: 9000, field: (d, _x, _y, z) => Math.max(d, z - zc), ...o }));
    put('heart.leftVentricle', slice([...L(/^VH_F_left_ventricle$/), ...L(/^VH_F_interventricular_septum$/)], { tris: 11000 }), 'h');
    put('heart.rightVentricle', slice(L(/^VH_F_right_ventricle$/)), 'h');
    // Las aurículas traen paredes muy finas: se engruesan un poco hacia fuera.
    const thin = (d, _x, _y, z) => Math.max(d - 0.1, z - zc);
    put('heart.leftAtrium', slice(L(/^VH_F_left_cardiac_atrium$/), { field: thin, cell: 0.12, pad: 0.15, tris: 7000 }), 'h');
    put('heart.rightAtrium', slice(L(/^VH_F_right_cardiac_atrium$/), { field: thin, cell: 0.12, pad: 0.15, tris: 7000 }), 'h');
    const pap = L(/^VH_F_papillary_muscle_of_heart_(ant|antlat|posmed)$/);
    put('heart.papillary', carve(pap, { cell: 0.12, tris: 2600, islands: 0.01, field: (d, _x, _y, z) => Math.max(d, z - zc - 0.35) }), 'h');
  }

  {
    // Coronarias: solo el tramo que queda detrás del corte.
    const S = 1.3;
    const mi = centre(get(/^VH_F_mitral_valve$/));
    const tr = centre(get(/^VH_F_tricuspid_valve$/));
    const ap = new THREE.Vector3();
    each(get(/^VH_F_left_ventricle$/)[0], (x, y, z) => { const p = V([x, y, z]); if (!ap.lengthSq() || p.distanceTo(mi) > ap.distanceTo(mi)) ap.copy(p); });
    const mid = mi.clone().lerp(tr, 0.5);
    const T = local(mid, basis(mid.clone().sub(ap), mi.clone().sub(tr)), S);
    put('heart.coronaries', carve(to(get(/^VH_F_(right_coronary_artery|right_marginal_artery|left_circumflex_artery|left_marginal_branch|left_anterior_descending\w*|posterior_left_ventricular_branch|left_posterior_descending\w*|diagonal_branch\w*)$/), T), { cell: 0.1, pad: 0.15, tris: 4000, islands: 0.03, field: (d, _x, _y, z) => Math.max(d - 0.04, z - 1.2) }), 'h');
  }

  // ── Riñón derecho: corte frontal por el hilio ──
  {
    const S = 1.5;
    const outer = get(/^VH_F_outer_cortex_of_kidney_R$/);
    const c = box(outer).getCenter(new THREE.Vector3());
    const hil = centre(get(/^VH_F_renal_pelvis_R$/));
    const pole = [new THREE.Vector3(0, -1e3), new THREE.Vector3(0, 1e3)];
    each(outer[0], (x, y, z) => { if (y > pole[0].y || pole[0].y === 0) pole[0].set(x, y, z); if (y < pole[1].y) pole[1].set(x, y, z); });
    pole[0].set(0, -1e3, 0); each(outer[0], (x, y, z) => { if (y > pole[0].y) pole[0].set(x, y, z); });
    const T = local(c, basis(pole[0].clone().sub(pole[1]), hil.clone().sub(c)), S);
    const L = (re) => to(get(re), T);
    const col = L(/^VH_F_(outer_cortex_of_kidney|renal_column)_R$/);
    const pyr = L(/^VH_F_renal_pyramid_R_/);
    const whole = [...col, ...pyr];
    // Cada pirámide conserva su forma y se acerca al plano del corte; la que mira de frente a la pelvis se omite.
    const cut0 = pyr.filter((q) => Math.abs(centre([q]).z) < 2.7).map((q) => { const dz = -centre([q]).z * 0.92; const pos = q.pos.slice(); for (let i = 2; i < pos.length; i += 3) pos[i] += dz; return { ...q, pos }; });
    const pel = L(/^VH_F_(minor_calyx|major_calyx|renal_pelvis)_R/);
    const zc = 0.15;
    const cut = (z0) => (_x, _y, z) => z > z0 - 0.05;
    const b = { lo: box(col).min.addScalar(-0.6), hi: box(col).max.addScalar(0.6) };
    // El original trae cortezas huecas: se rellena lo que queda encerrado, menos el seno alrededor de la pelvis.
    const shell = bvhOf(whole);
    const ray = new THREE.Ray();
    const AX = [[1, 0.02, 0.01], [-1, 0.01, 0.02], [0.01, 1, 0.02], [0.02, -1, 0.01], [0.02, 0.01, 1], [0.01, 0.02, -1]];
    const closed = (x, y, z) => { let n = 0; ray.origin.set(x, y, z); for (const a of AX) { ray.direction.set(...a).normalize(); if (shell.raycastFirst(ray, THREE.DoubleSide)) n++; } return n >= 5; };
    put('kidney.capsule', face(carve(L(/^VH_F_outer_cortex_of_kidney_R$/), { cell: 0.13, pad: 0.55, tris: 6000, field: (d, x, y, z) => (d > 0 && d < 0.6 && z < zc + 0.4 && closed(x, y, z) ? 0.5 : Math.max(Math.abs(d - 0.24) - 0.1, z - zc - 0.1)) }), cut(zc + 0.1)), 'k');
    put('kidney.cortex', face(carve(whole, { cell: 0.13, box: b, tris: 11000, others: [cut0, pel], field: (d, x, y, z, e) => Math.max(d > 0 && z < zc + 0.3 && e[1] > 0.55 && closed(x, y, z) ? -0.2 : d - 0.12, z - zc, -e[0], 0.05 - e[1]) }), cut(zc)), 'k');
    // Pirámides con estrías hacia la papila: la dirección de las fibras va del borde a la pelvis.
    const m = face(carve(cut0, { cell: 0.11, tris: 9000, islands: 0.004, field: (d, _x, _y, z) => Math.max(d - 0.03, z - zc - 0.04) }), cut(zc + 0.03));
    const h = V(T(hil.x, hil.y, hil.z));
    m.axis = new Float32Array(m.pos.length);
    each(m, (x, y, z, i) => { const v = V([h.x - 0.8 - x, (h.y - y) * 0.9, 0]).normalize(); m.axis.set([v.x, v.y, 0], i * 3); });
    put('kidney.medulla', m, 'k');
    put('kidney.pelvis', carve(pel, { cell: 0.1, pad: 0.15, tris: 7000, islands: 0.003, field: (d) => d - 0.09 }), 'k');
    const flat = cut0.map((p) => { const q = centre([p]); return [+q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2)]; });
    console.log('pirámides', JSON.stringify(flat), 'hilio', h.toArray().map((x) => +x.toFixed(2)));
  }

  // ── Fémur izquierdo abierto por delante; la diáfisis se acorta para ver las dos epífisis ──
  {
    const F = raw(/^Left femur$/);
    const b = box(F);
    const s = 0.72;
    const [y0, y1] = [b.min.y + 9.5, b.max.y - 11.5];
    const k = 8.4 / (y1 - y0);
    const Y = (y) => (y < y0 ? (y - y0) * s - 4.4 : y > y1 ? (y - y1) * s + 4 : (y - y0) * k - 4.4);
    // Centro de la diáfisis a cada altura: se endereza la curva para que el corte siga el conducto medular.
    const axis = Array.from({ length: 21 }, (_, i) => { const yy = y0 + ((y1 - y0) * i) / 20; const q = new THREE.Box3(); each(F[0], (x, y, z) => { if (Math.abs(y - yy) < 1.6) q.expandByPoint(V([x, y, z])); }); return q.getCenter(new THREE.Vector3()); });
    const at = (y) => { const t = clamp01((y - y0) / (y1 - y0)) * 20; const i = Math.min(19, Math.floor(t)); return axis[i].clone().lerp(axis[i + 1], t - i); };
    const fine = to(F, (x, y, z) => { const c = at(y); return [(x - c.x) * s, Y(y), (z - c.z) * s]; });
    const m = subdivide(fine[0]);
    const list = [compact(m)];
    const zc = 0.1;
    const mid = (y) => smooth((5.6 - Math.abs(y + 0.2)) / 1.6);
    const wall = (y) => 0.16 + 0.24 * mid(y);
    const cut = (z0) => (_x, _y, z) => z > z0 - 0.05;
    const tr = (x, y, z, q) => Math.abs(Math.sin(x * 2.3 * q) * Math.cos(y * 2.1 * q) + Math.sin(y * 2.3 * q) * Math.cos(z * 2.2 * q) + Math.sin(z * 2.4 * q) * Math.cos(x * 2 * q)) - 0.36;
    put('femur.compact', face(carve(list, { cell: 0.11, tris: 11000, field: (d, _x, y, z) => Math.max(d, -(d + wall(y)), z - zc) }), cut(zc)));
    put('femur.spongy', face(carve(list, { cell: 0.105, tris: 15000, islands: 0.002, field: (d, x, y, z) => Math.max(d + wall(y) - 0.03, tr(x, y, z, 2) * 0.24, 4.3 - Math.abs(y + 0.2), z - zc + 0.04) }), cut(zc - 0.04)));
    put('femur.marrow', carve(list, { cell: 0.12, tris: 3000, field: (d, _x, y, z) => Math.max(d + wall(y) + 0.02, Math.abs(y + 0.2) - 4.7, z - zc + 0.06) }));
    const head = V([0, 0, 0]);
    let n = 0;
    each(list[0], (x, y, z) => { if (x < -2.2 && y > 7) { head.add(V([x, y, z])); n++; } });
    head.divideScalar(n || 1);
    console.log('cabeza femoral', head.toArray().map((x) => +x.toFixed(2)), 'caja', box(list).min.toArray().map((x) => +x.toFixed(1)), box(list).max.toArray().map((x) => +x.toFixed(1)));
    put('femur.cartilage', face(carve(list, { cell: 0.09, pad: 0.2, tris: 5000, islands: 0.02, field: (d, x, y, z) => {
      const top = Math.max(head.x + 0.55 - x > 0 ? -1 : (x - head.x - 0.55) * 0.9, 6.8 - y);
      const low = y + 9.3 - 0.25 * Math.abs(x);
      return Math.max(d - 0.15 * smooth(-Math.min(top, low) / 0.4 + 0.2), -d + 0.005, z - zc, Math.min(top, low));
    } }), cut(zc)));
    // Periostio: despegado en la mitad de la diáfisis.
    put('femur.periosteum', carve(list, { cell: 0.09, pad: 0.2, tris: 4000, field: (d, x, y, z) => Math.max(d - 0.1, -d + 0.02, Math.abs(y + 0.2) - 4.2, y > 0.6 + 0.3 * Math.sin(x * 5) ? 0.35 - Math.abs(x) - z * 0.2 + (x < 0 ? 9 : 0) : -1, z - 0.02) }));
  }

  // ── Articulaciones ──
  const clip = (list, o) => carve(list, { cell: 0.14, tris: 5000, ...o });
  /** Cartílago: capa sobre la cara de `a` que queda a menos de `reach` de `b`; el borde se hunde en el hueso. */
  const cartilage = (a, b, reach, thick = 0.16, zone = () => true) => {
    const bv = bvhOf(b);
    const p = new THREE.Vector3();
    const out = [];
    for (const m0 of a) {
      let m = m0;
      while (m.idx.length / 3 < 16000) m = subdivide(m);
      const nor = normals(m).getAttribute('normal');
      const q = {};
      const w = new Float32Array(m.pos.length / 3);
      each(m, (x, y, z, i) => { p.set(x, y, z); const near = bv.closestPointToPoint(p, q); const n = V([nor.getX(i), nor.getY(i), nor.getZ(i)]); const f = near.point.clone().sub(p).normalize().dot(n); w[i] = zone(x, y, z) ? Math.min((reach - near.distance) / (reach * 0.4), (f + 0.25) * 3, 1.5) : -1; });
      const nb = neighbours(m);
      for (let k = 0; k < 14; k++) { const q2 = w.slice(); nb.forEach((l, i) => { let s = 0; for (const j of l) s += Math.max(-1.5, q2[j]); w[i] = s / l.size; }); }
      const pos = m.pos.slice();
      w.forEach((t, i) => { const o = t <= 0 ? -0.07 : thick * smooth(t) - 0.05; for (let c = 0; c < 3; c++) pos[i * 3 + c] += nor.array[i * 3 + c] * o; });
      const idx = m.idx.filter((_, i) => { const t = i - (i % 3); return [0, 1, 2].some((c) => w[m.idx[t + c]] > -0.15); });
      if (idx.length) { const c = compact({ pos, idx }); out.push({ ...c, idx: simplify(c.pos, c.idx, 1500, 0.02) }); }
    }
    return out.map((m) => compact(m));
  };
  const joint = (type, fixed, moving, { reach, cf, cm, cart = 0.16, cell, zone, fine = 1 }) => {
    [fixed, moving] = [fixed, moving].map((l) => l.map((m) => refine(m, fine)));
    put(`${type}.fixed`, clip(fixed, { field: (d, x, y, z) => Math.max(d, cf(x, y, z)), ...(cell ? { cell } : {}) }), 'none');
    put(`${type}.moving`, clip(moving, { field: (d, x, y, z) => Math.max(d, cm(x, y, z)), ...(cell ? { cell } : {}) }), 'none');
    for (const m of cartilage(fixed, moving, reach, cart, zone)) add(`${type}.fixedC`, 'organs', Object.assign(m, { ctx: 'none' }));
    for (const m of cartilage(moving, fixed, reach, cart, zone)) add(`${type}.movingC`, 'organs', Object.assign(m, { ctx: 'none' }));
  };
  /** Redondeo del hueso por donde se corta: tapa plana con borde suave. */
  const off = -1;
  const span = (m, lo, hi) => { const q = new THREE.Vector3(); let n = 0; each(m, (x, y, z) => { if (y > lo && y < hi) { q.add(V([x, y, z])); n++; } }); return q.divideScalar(n || 1); };
  {
    // Codo: eje entre epicóndilos.
    const hu = raw(/^Left humerus$/);
    const ul = raw(/^Left ulna$/);
    const ra = raw(/^Left radius$/);
    const b = box(hu);
    const low = b.min.y;
    let [p, q] = [null, null];
    each(hu[0], (x, y, z) => { if (y < low + 4.5) { if (!p || x < p.x) p = V([x, y, z]); if (!q || x > q.x) q = V([x, y, z]); } });
    const shaft = span(hu[0], low + 12, low + 18);
    const X = q.clone().sub(p);
    const o = span(hu[0], low, low + 2.2);
    const B = basis(shaft.clone().sub(o), X);
    const T = local(o, B, 0.95);
    const [h2, u2, r2] = [to(hu, T), to(ul, T), to(ra, T)];
    // El antebrazo se lleva a la extensión completa girando sobre el eje del codo.
    const f = span(u2[0], -14, -8);
    const a = Math.atan2(f.z, -f.y);
    const R = (x, y, z) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
    const fore = to([...u2, ...r2], R);
    joint('hinge', h2, fore, { reach: 0.85, cf: (_x, y) => y - 9, cm: (_x, y) => -10 - y });
  }
  {
    // Cadera izquierda: centro de la cabeza femoral en el origen.
    const fe = raw(/^Left femur$/);
    const hip = raw(/^Left hip bone$/);
    const top = box(fe).max.y;
    const pts = [];
    each(fe[0], (x, y, z) => { if (y > top - 5.4) pts.push([x, y, z]); });
    const minX = Math.min(...pts.map((v) => v[0]));
    const c = sphere(pts.filter((v) => v[0] < minX + 3.4));
    console.log('cabeza femoral r', c.r.toFixed(2));
    const T = local(c.c, world, 0.74);
    joint('ball', to(hip, T), to(fe, T), { reach: 0.62, cf: (_x, y) => y - 8.6, cm: (_x, y) => -11 - y, cart: 0.15 });
  }
  {
    // Radio y cúbito proximales: eje por la cabeza del radio.
    const ra = raw(/^Left radius$/);
    const ul = raw(/^Left ulna$/);
    const top = box(ra).max.y;
    const o = span(ra[0], top - 1.2, top + 1);
    const n = span(ra[0], top - 3.6, top - 2.4);
    const u = span(ul[0], top - 2, top);
    const T = local(o, basis(o.clone().sub(n), o.clone().sub(u)), 1.2);
    const P = (x, y, z) => { const v = T(x, y, z); return [v[0] + 0.7, v[1] + 3.8, v[2]]; };
    joint('pivot', to(ul, P), to(ra, P), { reach: 0.7, cf: (_x, y) => Math.max(-9 - y, off), cm: (_x, y) => -9 - y, zone: (_x, y) => y > 2.2, fine: 2 });
  }
  {
    // Trapecio y primer metacarpiano.
    const tz = raw(/^Left trapezium$/);
    const mc = raw(/^Left first metacarpal bone$/);
    const bv = bvhOf(tz);
    const h = {};
    let best = 1e9;
    const near = [];
    each(mc[0], (x, y, z) => { const r = bv.closestPointToPoint(V([x, y, z]), h); near.push([r.distance, V([x, y, z]).lerp(r.point, 0.5)]); best = Math.min(best, r.distance); });
    near.sort((a, b) => a[0] - b[0]);
    const o = near.slice(0, 14).reduce((s, v) => s.add(v[1].clone().divideScalar(14)), new THREE.Vector3());
    const ix = centre(raw(/^Left second metacarpal bone$/));
    const T = local(o, basis(centre(mc).sub(centre(tz)), ix.sub(centre(mc)).negate()), 2.05);
    joint('saddle', to(tz, T), to(mc, T), { reach: 0.75, cf: () => off, cm: () => off, cell: 0.12, fine: 3 });
  }
  {
    // Grande y ganchoso: caras casi planas.
    const a = raw(/^Left hamate$/);
    const b = raw(/^Left capitate$/);
    const [ca, cb] = [centre(a), centre(b)];
    const T = local(ca.clone().lerp(cb, 0.5), basis(cb.clone().sub(ca), V([0, 1, 0])), 2.5);
    joint('plane', to(a, T), to(b, T), { reach: 0.8, cf: () => off, cm: () => off, cell: 0.12, fine: 3 });
  }
  {
    // Muñeca: radio y cúbito con el carpo y los metacarpianos.
    const ra = raw(/^Left radius$/);
    const ul = raw(/^Left ulna$/);
    const car = raw(/^Left (scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate|(first|second|third|fourth|fifth) metacarpal bone)$/);
    const low = box(ra).min.y;
    const o = centre(raw(/^Left (scaphoid|lunate)$/)).lerp(span(ra[0], low, low + 1), 0.42);
    const up = span(ra[0], low + 5, low + 9);
    const T = local(o, basis(o.clone().sub(up), centre(raw(/^Left scaphoid$/)).sub(centre(raw(/^Left triquetral$/)))), 1.05);
    joint('condyloid', to([...ra, ...ul], T), to(car, T), { reach: 0.5, cf: (_x, y) => -9.4 - y, cm: (_x, y) => y - 8.2, cell: 0.13, cart: 0.12, fine: 2, zone: (_x, y) => y < 1.6 });
  }

  // ── Encéfalo por lóbulos, en su sitio del cuerpo ──
  const LOBES = {
    frontalLobe: /^(Left|Right) (superior|middle|inferior) frontal gyrus$|^(Left|Right) (precentral|cingulate) gyrus$|^Orbital gyrus$|rectus gyrus|straight gyrus/i,
    parietalLobe: /(postcentral|supramarginal|angular) gyrus$|superior parietal lobule$/,
    temporalLobe: /(temporal|fusiform|parahippocampal) gyrus$|(Left|Right) insula$/,
    occipitalLobe: /occipital lobe$/,
  };
  const gather = (list, tris) => { const pos = []; const idx = []; for (const m of list) { const b = pos.length / 3; for (const x of m.pos) pos.push(x); for (const i of m.idx) idx.push(i + b); } const P = Float32Array.from(pos); return compact({ pos: P, idx: simplify(P, Uint32Array.from(idx), tris, 0.05) }); };
  for (const [id, re] of Object.entries(LOBES)) put(`brain.${id}`, gather(raw(re), id === 'frontalLobe' ? 13000 : 8000), 'brain');
  put('brain.corpusCallosum', gather(raw(/^Corpus callosum$/), 2600));
  put('brain.thalamus', gather(raw(/^(Left|Right) thalamus$/), 1400));

  // ── Estómago abierto por delante ──
  {
    const st = raw(/^Stomach$/);
    const b = box(st);
    const c = b.getCenter(new THREE.Vector3());
    const s = 7.6 / (b.max.y - b.min.y);
    console.log('estómago', b.min.toArray().map((x) => +x.toFixed(1)), b.max.toArray().map((x) => +x.toFixed(1)));
    const L = to(st, (x, y, z) => [(x - c.x) * s, (y - c.y) * s, (z - c.z) * s]).map((m) => compact(subdivide(m)));
    const zf = (x, y) => 0.25 + 0.05 * Math.sin(x * 2 + y);
    put('gut.stomach', face(carve(L, { cell: 0.13, tris: 9000, field: (d, x, y, z) => Math.max(d, -(d + 0.36 + 0.09 * Math.sin((x - y * 0.6) * 5.2 + Math.sin(y * 1.6)) * smooth(-d / 0.4)), z - zf(x, y)) }), (x, y, z) => z > zf(x, y) - 0.06));
  }

  // ── Piezas sueltas para los circuitos y el oído ──
  const single = (m, tris) => compact({ pos: Float32Array.from(m.pos), idx: simplify(Float32Array.from(m.pos), m.idx, tris, 0.05) });
  put('node.kidney', single(refine(raw(/^Left kidney$/)[0], 1), 5000));
  {
    // Hemisferio derecho visto por su cara medial, con cuerpo calloso, tálamo, tronco y cerebelo cortados por la línea media.
    const half = (re, tone) => raw(re).map((m) => { const q = compact({ pos: Float32Array.from(m.pos), idx: m.idx.filter((_, i, a) => { const t = i - (i % 3); return [0, 1, 2].every((c) => m.pos[a[t + c] * 3] < 0.12); }) }); q.mix = new Float32Array(q.pos.length / 3).fill(tone); return q; }).filter((m) => m.idx.length);
    const l = [...half(/^Right .*(gyrus|insula|occipital lobe|parietal lobule)$/, 0), ...half(/^Orbital gyrus$|^Cerebellum$/, 0), ...half(/^(Corpus callosum|Septum of telencephalon)$/, 0.5), ...half(/^(Right thalamus|Pons|Medulla oblongata|Midbrain)$/, 1)];
    const total = l.reduce((s, m) => s + m.idx.length / 3, 0);
    const turn = (x, y, z) => [-z, y, x];
    for (const m of l) { const q = compact({ pos: m.pos, idx: simplify(m.pos, m.idx, Math.max(60, Math.round((m.idx.length / 3 / total) * 15000)), 0.05) }); const r = { ...q, pos: Float32Array.from(mapPos(q, turn).pos), mix: new Float32Array(q.pos.length / 3).fill(m.mix[0]) }; add('node.hemisphere', 'organs', Object.assign(r, { ctx: 'brain' })); }
  }
  put('node.adrenal', single(refine(raw(/^Left adrenal gland$/)[0], 1), 4000));
  {
    const e = raw(/^External ear$/).map((m) => compact({ pos: Float32Array.from(m.pos), idx: m.idx.filter((_, i) => m.pos[m.idx[i - (i % 3)] * 3] < 0) })).filter((m) => m.idx.length);
    const c = box(e).getCenter(new THREE.Vector3());
    const a = 1.05;
    const s = 8 / (box(e).max.y - box(e).min.y);
    put('ear.pinna', single(refine(to(e, (x, y, z) => { const [u, v, w] = [(x - c.x) * s, (y - c.y) * s, (z - c.z) * s]; return [u * Math.cos(a) + w * Math.sin(a), v, -u * Math.sin(a) + w * Math.cos(a)]; })[0], 1), 6000));
  }
}
/** Esfera por mínimos cuadrados. */
function sphere(pts) {
  const A = Array.from({ length: 4 }, () => new Float64Array(5));
  for (const [x, y, z] of pts) { const r = [2 * x, 2 * y, 2 * z, 1]; const b = x * x + y * y + z * z; for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) A[i][j] += r[i] * r[j]; A[i][4] += r[i] * b; } }
  for (let c = 0; c < 4; c++) { let p = c; for (let r = c; r < 4; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; for (let r = 0; r < 4; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 5; k++) A[r][k] -= f * A[c][k]; } }
  const s = A.map((r, i) => r[4] / r[i]);
  return { c: V(s.slice(0, 3)), r: Math.sqrt(s[3] + s[0] ** 2 + s[1] ** 2 + s[2] ** 2) };
}