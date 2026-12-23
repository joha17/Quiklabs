/** Catálogo por área: cada laboratorio tiene un área conocida y con texto; Química p01…p10, Biología b01… y Física f101…. */
import { describe, expect, it } from 'vitest';
import { AREAS, LAB_SUBJECT, SUBJECTS } from '../../app/labCatalog';
import { ATLAS_IDS } from '../../labs/registry';
import menu from '../../locales/es/practice3.json';

describe('catálogo de laboratorios por área', () => {
  it('Anatomía es un segmento propio, con las once sesiones del atlas y sin prácticas calificadas', () => {
    expect(AREAS).toEqual([...SUBJECTS, 'anatomy']);
    for (const a of AREAS) expect((menu.menu.subject as Record<string, string>)[a], a).toBeTruthy();
    expect(ATLAS_IDS).toHaveLength(11);
    expect(Object.values(LAB_SUBJECT)).not.toContain('anatomy');
  });

  it('cada laboratorio tiene un área válida con nombre en el menú', () => {
    for (const [id, sub] of Object.entries(LAB_SUBJECT)) {
      expect(SUBJECTS, id).toContain(sub);
      expect((menu.menu.subject as Record<string, string>)[sub], sub).toBeTruthy();
    }
    for (const [id, sub] of Object.entries(LAB_SUBJECT)) expect(sub, id).toBe(id.startsWith('b') ? 'biology' : id.startsWith('f') ? 'physics' : 'chemistry');
    expect(Object.keys(LAB_SUBJECT).filter((id) => id.startsWith('p'))).toHaveLength(10);
    expect(LAB_SUBJECT.b01).toBe('biology');
    expect(LAB_SUBJECT.b02).toBe('biology');
  });
});
