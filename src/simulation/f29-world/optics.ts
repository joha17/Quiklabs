/**
 * Trazadores de rayos de F29 (§3, «propagación de rayos con geometría de interfaces»). Funciones puras sobre el estado:
 *
 * - Mesa de rayos (plano horizontal z = 3,3 cm): el haz sale de la rendija hacia +x, cruza el borde del disco y busca la
 *   superficie REAL más cercana del elemento montado: la cara del espejo plano (refleja por delante, el respaldo es opaco)
 *   o las dos caras del bloque semicircular (cara plana y arco). En cada interfaz se calcula la normal en el punto de
 *   contacto, Snell, la reflexión total interna y el reparto de Fresnel (luz no polarizada); dentro del vidrio se aplica
 *   la absorción. Un bloque descentrado o un haz corrido refracta también en el arco: nada se «corrige» a mano.
 * - Banco de espejos (plano meridional): rayos desde la punta de la flecha a puntos del espejo esférico EXACTO
 *   (intersección con la esfera, no paraxial), reflejados hacia el plano de la pantalla; la media pantalla tapa los
 *   rayos que pasan bajo el eje. La imagen es el centroide de la mancha y su desenfoque, el ancho de la mancha.
 */
import type { F29World, FilterColor } from './types';
import { GEOF29, detectorXY, discNormal, elementFrame } from './geometry';

const G = GEOF29;
const DEG = Math.PI / 180;
type V = [number, number];

const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1]];
const addS = (a: V, b: V, s: number): V => [a[0] + b[0] * s, a[1] + b[1] * s];
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / l, a[1] / l];
};
const wrap360 = (d: number) => ((d % 360) + 360) % 360;
/** Diferencia angular mínima (°) entre dos direcciones. */
export const angDiff = (a: number, b: number) => {
  const d = Math.abs(wrap360(a) - wrap360(b));
  return Math.min(d, 360 - d);
};

export interface BeamSeg {
  a: V;
  b: V;
  p: number;
  glass: boolean;
  color: FilterColor;
}

export interface BeamExit {
  /** Punto donde el haz sale por el borde del disco y ángulo de ese punto (° del marco de la sala). */
  q: V;
  psi: number;
  d: V;
  p: number;
  color: FilterColor;
  /** Haz central (rendija simple o haz del medio de la múltiple). */
  central: boolean;
}

export interface TraceResult {
  segs: BeamSeg[];
  exits: BeamExit[];
  /** Punto de entrada del haz central al borde del disco (lo que se lee como «incidente»). */
  entry: { q: V; psi: number } | null;
  /** El haz central llegó a la cara plana desde el vidrio por encima del crítico. */
  tir: boolean;
  /** El haz golpeó el respaldo opaco del espejo. */
  backHit: boolean;
  /** El cabezal del fotómetro corta el haz incidente. */
  detectorBlocks: boolean;
  power: { input: number; out: number; absorbed: number; blocked: number; dropped: number };
}

/** Índice del bloque para un filtro (Cauchy con el coeficiente A del lote). */
export function blockIndex(w: F29World, color: FilterColor): number {
  const lam = w.params.lamp.lambda[color];
  return w.truth.blockA + w.params.block.B / (lam / 1000) ** 2;
}

interface Ray {
  o: V;
  d: V;
  p: number;
  inGlass: boolean;
  depth: number;
  color: FilterColor;
  central: boolean;
}

const EPS = 1e-7;

/** Cruce de una semirrecta con una circunferencia (el t > tMin más chico) o null. */
function hitCircle(o: V, d: V, c: V, R: number, tMin = EPS): number | null {
  const oc = sub(o, c);
  const b = dot(oc, d);
  const cc = dot(oc, oc) - R * R;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const t1 = -b - s;
  const t2 = -b + s;
  if (t1 > tMin) return t1;
  if (t2 > tMin) return t2;
  return null;
}

/** Cruce de SALIDA de una semirrecta con una circunferencia (la raíz mayor, si es positiva) o null. */
function hitCircleFar(o: V, d: V, c: V, R: number): number | null {
  const oc = sub(o, c);
  const b = dot(oc, d);
  const disc = b * b - (dot(oc, oc) - R * R);
  if (disc < 0) return null;
  const t = -b + Math.sqrt(disc);
  return t > EPS ? t : null;
}

/** Cruce con un segmento (centro c, dirección t, semilargo h) o null; devuelve t del rayo. */
function hitSegment(o: V, d: V, c: V, nrm: V, tan: V, h: number): number | null {
  const den = dot(d, nrm);
  if (Math.abs(den) < 1e-12) return null;
  const t = dot(sub(c, o), nrm) / den;
  if (t <= EPS) return null;
  const p = addS(o, d, t);
  return Math.abs(dot(sub(p, c), tan)) <= h ? t : null;
}

/** Trazado completo de la mesa de rayos con el estado actual. */
export function traceRayTable(w: F29World): TraceResult {
  const res: TraceResult = { segs: [], exits: [], entry: null, tir: false, backHit: false, detectorBlocks: false, power: { input: 0, out: 0, absorbed: 0, blocked: 0, dropped: 0 } };
  const L = w.lamp;
  if (!L.on || L.interlocked) return res;
  const P: V = [G.P.x, G.P.y];
  const Rr = G.discR;
  const pr = w.params;
  const total = pr.lamp.power[L.filter];
  const colors: FilterColor[] = L.filter === 'none' ? ['red', 'green', 'blue'] : [L.filter];
  const offsets = L.slit === 'multi' ? [-pr.lamp.multiSep, 0, pr.lamp.multiSep] : [0];
  const pEach = total / (colors.length * offsets.length);
  const minP = total * 1e-4;
  const f = elementFrame(w);
  const it = w.platform.item;
  const damaged = it !== 'none' && !!w.damaged[it === 'mirror' ? 'mirror01' : 'block01'];
  const [dx, dy] = detectorXY(w);
  const dh = G.detector.half;
  const queue: Ray[] = [];
  for (const color of colors) {
    for (const off of offsets) {
      const o: V = [G.lamp.nose.x1, G.P.y + L.aimCm + off];
      queue.push({ o, d: [1, 0], p: pEach, inGlass: false, depth: 0, color, central: off === 0 });
      res.power.input += pEach;
    }
  }
  // Bloque: normal de la cara plana hacia afuera (m), arco del lado −m.
  const m: V = w.platform.orient === 'flat' ? f.n : [-f.n[0], -f.n[1]];
  const R = pr.block.R;
  const nGlassOf = (c: FilterColor) => blockIndex(w, c);
  let guard = 0;
  while (queue.length && guard++ < 400) {
    const r = queue.shift()!;
    if (r.p < minP || r.depth > 10) {
      res.power.dropped += r.p;
      continue;
    }
    // Entrada al disco: el haz que viene de la fuente cruza el borde; el cabezal del fotómetro puede cortarlo antes.
    if (r.depth === 0) {
      const tq = hitCircle(r.o, r.d, P, Rr);
      const tDet = (() => {
        // Caja del cabezal: el haz va en +x a la altura y0.
        if (Math.abs(r.o[1] - dy) > dh) return null;
        const t = dx - dh - r.o[0];
        return t > 0 ? t : null;
      })();
      if (tDet !== null && (tq === null || tDet < tq + Rr)) {
        // El cabezal está entre la fuente y el elemento: el haz termina en él.
        const b = addS(r.o, r.d, tDet);
        res.segs.push({ a: r.o, b, p: r.p, glass: false, color: r.color });
        res.power.blocked += r.p;
        res.detectorBlocks = true;
        continue;
      }
      if (tq !== null && r.central && !res.entry) {
        const q = addS(r.o, r.d, tq);
        res.entry = { q, psi: wrap360(Math.atan2(q[1] - P[1], q[0] - P[0]) / DEG) };
      }
    }
    // Superficie más cercana del elemento.
    let best: { t: number; kind: 'mirror' | 'flat' | 'arc' } | null = null;
    const consider = (t: number | null, kind: 'mirror' | 'flat' | 'arc') => {
      if (t !== null && (!best || t < best.t)) best = { t, kind };
    };
    if (it === 'mirror') consider(hitSegment(r.o, r.d, f.C, f.n, f.t, pr.planeMirror.len / 2), 'mirror');
    if (it === 'block') {
      consider(hitSegment(r.o, r.d, f.C, m, [-m[1], m[0]], R), 'flat');
      // Arco: cruces con la circunferencia del lado −m (los dos posibles).
      const oc = sub(r.o, f.C);
      const b = dot(oc, r.d);
      const cc = dot(oc, oc) - R * R;
      const disc = b * b - cc;
      if (disc >= 0) {
        const s = Math.sqrt(disc);
        for (const t of [-b - s, -b + s]) {
          if (t <= EPS) continue;
          const pnt = addS(r.o, r.d, t);
          if (dot(sub(pnt, f.C), m) < -1e-9) consider(t, 'arc');
        }
      }
    }
    const hit = best as { t: number; kind: 'mirror' | 'flat' | 'arc' } | null;
    if (!hit) {
      // Sale del disco: punto del borde (el cruce de salida) y continúa hasta 26 cm del centro (o hasta el cabezal del fotómetro).
      const tq = hitCircleFar(r.o, r.d, P, Rr);
      const q = tq !== null ? addS(r.o, r.d, tq) : r.o;
      const psi = wrap360(Math.atan2(q[1] - P[1], q[0] - P[0]) / DEG);
      const tFar = hitCircleFar(r.o, r.d, P, 26) ?? 0;
      const inDet = !w.detector.reversed && angDiff(psi, w.detector.psiDeg) <= pr.detector.acceptDeg + 3;
      const end = inDet ? addS(r.o, r.d, Math.max(0, (hitCircleFar(r.o, r.d, P, G.detector.r - dh) ?? tFar))) : addS(r.o, r.d, tFar);
      res.segs.push({ a: r.o, b: end, p: r.p, glass: false, color: r.color });
      if (tq !== null) res.exits.push({ q, psi, d: r.d, p: r.p, color: r.color, central: r.central });
      res.power.out += r.p;
      continue;
    }
    const at = addS(r.o, r.d, hit.t);
    let p = r.p;
    if (r.inGlass) {
      const kept = p * Math.exp(-pr.block.alpha * hit.t);
      res.power.absorbed += p - kept;
      p = kept;
    }
    res.segs.push({ a: r.o, b: at, p: r.p, glass: r.inGlass, color: r.color });
    if (hit.kind === 'mirror') {
      if (dot(r.d, f.n) >= 0) {
        // Respaldo opaco: el haz termina allí (F29-E45).
        res.backHit = res.backHit || r.central;
        res.power.blocked += p;
        continue;
      }
      const refl = (damaged ? 0.55 : 1) * w.truth.mirrorRefl;
      res.power.absorbed += p * (1 - refl);
      const rd = addS(r.d, f.n, -2 * dot(r.d, f.n));
      queue.push({ o: at, d: norm(rd), p: p * refl, inGlass: false, depth: r.depth + 1, color: r.color, central: r.central });
      continue;
    }
    // Interfaz del bloque: normal hacia afuera en el punto de contacto.
    const nOut: V = hit.kind === 'flat' ? m : norm(sub(at, f.C));
    const entering = dot(r.d, nOut) < 0;
    const N: V = entering ? nOut : [-nOut[0], -nOut[1]];
    const ng = nGlassOf(r.color);
    const n1 = r.inGlass ? ng : 1;
    const n2 = r.inGlass ? 1 : ng;
    const cosi = Math.min(1, -dot(r.d, N));
    const eta = n1 / n2;
    const k = 1 - eta * eta * (1 - cosi * cosi);
    const rDir = norm(addS(r.d, N, 2 * cosi));
    // Un bloque desportillado dispersa parte del haz en cada cara (F29-E13).
    const scatter = damaged ? 0.15 : 0;
    if (scatter) {
      res.power.absorbed += p * scatter;
      p *= 1 - scatter;
    }
    if (k < 0) {
      if (hit.kind === 'flat' && r.central) res.tir = true;
      queue.push({ o: at, d: rDir, p, inGlass: r.inGlass, depth: r.depth + 1, color: r.color, central: r.central });
      continue;
    }
    const cost = Math.sqrt(k);
    const rs = (n1 * cosi - n2 * cost) / (n1 * cosi + n2 * cost);
    const rp = (n2 * cosi - n1 * cost) / (n2 * cosi + n1 * cost);
    const Rf = (rs * rs + rp * rp) / 2;
    const tDir = norm([eta * r.d[0] + (eta * cosi - cost) * N[0], eta * r.d[1] + (eta * cosi - cost) * N[1]]);
    queue.push({ o: at, d: rDir, p: p * Rf, inGlass: r.inGlass, depth: r.depth + 1, color: r.color, central: r.central });
    queue.push({ o: at, d: tDir, p: p * (1 - Rf), inGlass: !r.inGlass, depth: r.depth + 1, color: r.color, central: r.central });
  }
  for (const r of queue) res.power.dropped += r.p;
  return res;
}

/** Lectura geométrica del transportador para un punto del borde: ángulo con la línea normal del disco (0–90°). */
export function discAngleOf(w: F29World, q: V): number {
  const nu = discNormal(w);
  const u = norm(sub(q, [G.P.x, G.P.y]));
  return Math.acos(Math.min(1, Math.abs(dot(u, nu)))) / DEG;
}

/** Lado del disco de un punto del borde: +1 del lado de la fuente respecto de la línea de la superficie, −1 del otro. */
export function discSideOf(w: F29World, q: V): number {
  const nu = discNormal(w);
  return dot(sub(q, [G.P.x, G.P.y]), nu) >= 0 ? 1 : -1;
}

/** Haz que se lee: el incidente (entrada), el reflejado (más intenso del lado de la fuente) o el refractado (del otro lado). */
export function pickBeam(w: F29World, tr: TraceResult, beam: 'incident' | 'reflected' | 'refracted'): { q: V; psi: number; p: number } | null {
  if (beam === 'incident') return tr.entry ? { ...tr.entry, p: tr.power.input } : null;
  const want = beam === 'reflected' ? 1 : -1;
  let best: BeamExit | null = null;
  for (const e of tr.exits) {
    if (!e.central) continue;
    if (discSideOf(w, e.q) !== want) continue;
    if (tr.entry && angDiff(e.psi, tr.entry.psi) < 1.5) continue;
    if (!best || e.p > best.p) best = e;
  }
  const b = best as BeamExit | null;
  return b ? { q: b.q, psi: b.psi, p: b.p } : null;
}

/** Potencia que entra por la ventana del fotómetro (µW): haces que salen dentro de la aceptancia. */
export function detectorBeamPower(w: F29World, tr: TraceResult): number {
  if (w.detector.reversed) return 0;
  let s = 0;
  for (const e of tr.exits) if (angDiff(e.psi, w.detector.psiDeg) <= w.params.detector.acceptDeg) s += e.p;
  return s;
}

// ─────────────────────────── Banco de espejos ───────────────────────────

export interface BenchImage {
  /** Distancias desde el polo (cm): objeto, pantalla; radio del espejo montado (cm, convexo < 0). */
  dObj: number;
  uScr: number;
  R: number;
  /** Centroide de la mancha en la pantalla (cm, negativo bajo el eje), ancho de la mancha (mm), rayos que llegan. */
  height: number;
  blurMm: number;
  hits: number;
  /** Fracción de rayos tapados por la media pantalla. */
  vignette: number;
  /** El espejo forma imagen real delante (cóncavo con el objeto fuera del foco). */
  real: boolean;
}

/** Radio verdadero del espejo montado (cm) o NaN. */
export function mountedRadius(w: F29World): number {
  const m = w.bench.mounted;
  return m === 'concave' ? w.truth.Rconcave : m === 'convex' ? w.truth.Rconvex : NaN;
}

/** Imagen de la punta de la flecha sobre una pantalla a `sScr` (posición del índice en la regla). */
export function benchImage(w: F29World, sScr: number = w.bench.carriages.screen.s): BenchImage {
  const b = w.params.bench;
  const c = w.bench.carriages;
  const pole = c.mirror.s + b.poleOff;
  const dObj = c.object.s - pole;
  const uScr = sScr - pole;
  const R = mountedRadius(w);
  const out: BenchImage = { dObj, uScr, R, height: NaN, blurMm: Infinity, hits: 0, vignette: 0, real: false };
  if (!Number.isFinite(R) || !w.bench.objLampOn) return out;
  const a = w.bench.aperture === 'large' ? b.apLarge : b.apSmall;
  const h = b.objMm / 10;
  const K = 41;
  const ys: number[] = [];
  let blocked = 0;
  for (let k = 0; k < K; k++) {
    const v = a * ((2 * k) / (K - 1) - 1);
    const us = R - Math.sign(R) * Math.sqrt(R * R - v * v);
    const dxo = us - dObj;
    const dyo = v - h;
    const l = Math.hypot(dxo, dyo);
    const d: V = [dxo / l, dyo / l];
    // Media pantalla bajo el eje: el rayo que va al espejo cruza su plano.
    if (uScr < dObj && uScr > us) {
      const vc = h + ((uScr - dObj) / (us - dObj)) * (v - h);
      if (vc < -0.2 && vc > -(G.screen.z1 - G.screen.z0 + 0.2)) {
        blocked++;
        continue;
      }
    }
    const N: V = norm([R - us, -v]);
    const rd = norm(addS(d, N, -2 * dot(d, N)));
    if (rd[0] <= 1e-9) continue;
    const t = (uScr - us) / rd[0];
    if (t <= 0) continue;
    ys.push(v + t * rd[1]);
  }
  out.vignette = blocked / K;
  out.hits = ys.length;
  out.real = R > 0 && dObj > R / 2;
  if (ys.length < 2) return out;
  const mean = ys.reduce((s, x) => s + x, 0) / ys.length;
  const rms = Math.sqrt(ys.reduce((s, x) => s + (x - mean) ** 2, 0) / ys.length);
  out.height = mean;
  // Ancho de la mancha (2·RMS) con el trazo de la flecha (0,2 mm) en cuadratura, en mm.
  out.blurMm = Math.hypot(2 * rms * 10, 0.2);
  return out;
}

/** Posición de la pantalla (índice en la regla, cm) con la mancha más chica entre los topes, y su desenfoque. */
export function bestFocus(w: F29World): { s: number; blurMm: number } {
  const c = w.bench.carriages;
  const lo = c.mirror.s + G.extent.mirror[1] - G.extent.screen[0];
  const hi = c.object.s + G.extent.object[0] - G.extent.screen[1];
  let best = { s: lo, blurMm: Infinity };
  for (let s = lo; s <= hi + 1e-9; s += 0.5) {
    const b = benchImage(w, s).blurMm;
    if (b < best.blurMm) best = { s, blurMm: b };
  }
  // Afinado al 0,1 cm alrededor del mejor medio centímetro.
  for (let s = best.s - 0.5; s <= best.s + 0.5 + 1e-9; s += 0.1) {
    if (s < lo || s > hi) continue;
    const b = benchImage(w, s).blurMm;
    if (b < best.blurMm - 1e-12) best = { s: Math.round(s * 10) / 10, blurMm: b };
  }
  return best;
}
