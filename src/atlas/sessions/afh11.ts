import { defineSession } from './define';

export const afh11 = defineSession({
  id: 'afh11',
  code: 'AFH-11',
  group: 'reproductive',
  rootSceneId: 'bodyReproductive',
  scenes: 'reproOrgans seminiferous gametogenesis division ovaryCycle fertilization animalCell nucleus replication',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { division: 'gametogenesis', animalCell: 'seminiferous' },
});
