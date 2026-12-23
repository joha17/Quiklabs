/**
 * Catálogo de laboratorios por área científica: Química (`p01`…`p10`), Biología (`b01`…), Física (`f101`…) y
 * Anatomía (sesiones del atlas, `afh01`…). El área
 * de cada laboratorio se declara en `src/labs/registry.ts` (las tarjetas muestran la insignia, los paneles agrupan por
 * área y el filtro aparece solo cuando hay más de un área).
 */
import { AREAS, LAB_SUBJECT, SUBJECTS, type Area, type LabId, type Subject } from '../labs/registry';

export { AREAS, LAB_SUBJECT, SUBJECTS, type Area, type Subject };

export const subjectOf = (id: LabId): Subject => LAB_SUBJECT[id];
