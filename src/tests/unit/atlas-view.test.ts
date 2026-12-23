/** Atlas — visor: etiquetas, escala, cortes, contacto entre piezas, tiempo y búsqueda. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { search } from '../../app/atlas/texts';
import { CUT_DEFAULT, cutPlane, defaultCut } from '../../engine/atlas/clipping';
import { ROW, layoutLabels, spread } from '../../engine/atlas/labels';
import { metersPerUnit, scaleBar } from '../../engine/atlas/scaleBar';
import { cap, ell, rayVolume, sweepPiece } from '../../simulation/atlas-world/geometry';
import { bioSeconds, niceLength, niceTime, roundLength } from '../../simulation/core/units';

describe('atlas · etiquetas', () => {
  const items = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, text: '', x: 300 + ((i * 97) % 500), y: 300 + ((i * 13) % 60), rank: i }));
  it('no se enciman, no se salen y respetan el máximo aunque todas apunten al mismo sitio', () => {
    const b = layoutLabels(items, 1100, 700, 18);
    expect(b).toHaveLength(18);
    for (const side of ['l', 'r']) {
      const ys = b.filter((x) => x.side === side).map((x) => x.y).sort((p, q) => p - q);
      for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(ROW - 1e-6);
      expect(ys[0]).toBeGreaterThanOrEqual(ROW / 2);
      expect(ys[ys.length - 1]).toBeLessThanOrEqual(700 - ROW / 2);
    }
  });
  it('se quedan las de mayor rango', () => {
    expect(layoutLabels(items, 1100, 700, 5).map((b) => b.id).sort()).toEqual(['p35', 'p36', 'p37', 'p38', 'p39']);
  });
  it('si caben, cada una queda a la altura de su pieza', () => {
    expect(spread([50, 200, 400], 31, 20, 680)).toEqual([50, 200, 400]);
  });
});

describe('atlas · escala y tiempo', () => {
  it('la barra es redonda y equivale a los píxeles que ocupa', () => {
    const b = scaleBar(metersPerUnit(1.8, 172), 0.25)!;
    expect(b).toMatchObject({ value: 20, unit: 'cm' });
    expect(b.px * 0.25 * (1.8 / 172)).toBeCloseTo(0.2, 9);
    expect(scaleBar(metersPerUnit(0, 10), 1)).toBeNull();
  });
  it('va de metros a nanómetros', () => {
    expect([2, 0.05, 2e-3, 5e-6, 1e-8].map((m) => { const q = niceLength(roundLength(m)); return `${Math.round(q.value)} ${q.unit}`; })).toEqual(['2 m', '5 cm', '2 mm', '5 um', '10 nm']);
  });
  it('convierte el tiempo biológico y no inventa escala para el didáctico', () => {
    expect(bioSeconds(2, 'h')).toBe(7200);
    expect(bioSeconds(5, 'ev')).toBeNull();
    expect(niceTime(0.4)).toMatchObject({ value: 400, unit: 'ms', digits: 0 });
    expect(niceTime(86_400 * 3).unit).toBe('d');
  });
});

describe('atlas · cortes y piezas', () => {
  const b = new THREE.Sphere(new THREE.Vector3(1, 2, 3), 10);
  it('el corte quita un lado y «ver el otro lado» quita el opuesto', () => {
    const p = new THREE.Vector3(8, 2, 3);
    expect(cutPlane({ ...CUT_DEFAULT, axis: 'x', at: 0 }, b, new THREE.Plane()).distanceToPoint(p)).toBeLessThan(0);
    expect(cutPlane({ ...CUT_DEFAULT, axis: 'x', at: 0, flip: true }, b, new THREE.Plane()).distanceToPoint(p)).toBeGreaterThan(0);
    expect(cutPlane({ ...CUT_DEFAULT, axis: 'free', az: 45, el: 0, at: 0 }, b, new THREE.Plane()).normal.length()).toBeCloseTo(1, 9);
    expect(defaultCut({ axis: 'z', at: 8 }, b)!.at).toBeCloseTo(0.5, 9);
  });
  it('una pieza se detiene en el contacto y no atraviesa a la vecina', () => {
    const v = { a: [ell([0, 0, 0], 1)], b: [ell([5, 0, 0], 1)] };
    const r = sweepPiece('a', [0, 0, 0], [10, 0, 0], v, {});
    expect(r.contact).toBe('b');
    expect(r.offset[0]).toBeGreaterThan(2.2);
    expect(r.offset[0]).toBeLessThanOrEqual(3.1);
    expect(sweepPiece('a', [0, 0, 0], [0, 10, 0], v, {})).toEqual({ offset: [0, 10, 0], contact: null });
  });
  it('el rayo encuentra cápsulas y elipsoides por la cara de entrada', () => {
    expect(rayVolume([0, 0, 10], [0, 0, -1], ell([0, 0, 0], [1, 1, 2]))).toBeCloseTo(8, 9);
    expect(rayVolume([0, 0, 10], [0, 0, -1], cap([-3, 0, 0], [3, 0, 0], 1))! - 9).toBeLessThan(0.07);
    expect(rayVolume([0, 5, 10], [0, 0, -1], ell([0, 0, 0], 1))).toBeNull();
  });
});

describe('atlas · búsqueda', () => {
  it('encuentra sin tildes ni mayúsculas, entre estructuras, procesos y moléculas', () => {
    expect(search('GLUCOLISIS')[0]).toMatchObject({ kind: 'process', id: 'glycolysis' });
    expect(search('helicasa').some((e) => e.kind === 'actor')).toBe(true);
    expect(search('femur').length).toBeGreaterThan(0);
    expect(search('   ')).toEqual([]);
    expect(search('zzzz')).toEqual([]);
  });
});
