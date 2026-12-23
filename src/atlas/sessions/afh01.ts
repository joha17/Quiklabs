import { defineSession } from './define';

export const afh01 = defineSession({
  id: 'afh01',
  code: 'AFH-01',
  group: 'integumentary',
  rootSceneId: 'bodyIntegumentary',
  scenes: 'skinBlock epidermisColumn wound hairFollicle nailUnit touchSkin tissues collagen animalCell nucleus division replication transcription splicing translation aminoacids folding thermoBody clot inflammation',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { animalCell: 'epidermisColumn', clot: 'skinBlock', inflammation: 'wound', nucleus: 'animalCell', thermoBody: 'bodyIntegumentary', touchSkin: 'skinBlock', tissues: 'bodyIntegumentary' },
});
