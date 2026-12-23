import { defineSession } from './define';

export const afh02 = defineSession({
  id: 'afh02',
  code: 'AFH-02',
  group: 'skeletal',
  rootSceneId: 'bodySkeletal',
  scenes: 'planes cavities jointTypes longBone osteon boneRemodel fracture collagen calciumLoop animalCell',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { collagen: 'osteon', animalCell: 'boneRemodel', calciumLoop: 'bodySkeletal' },
});
