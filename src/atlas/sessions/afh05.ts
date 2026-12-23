import { defineSession } from './define';

export const afh05 = defineSession({
  id: 'afh05',
  code: 'AFH-05',
  group: 'nervous',
  rootSceneId: 'bodyNervous',
  scenes: 'brain spinalCord neuron axonMembrane synapse reflexArc autonomicMap eye retinaLayers ear cortiOrgan vestibular tasteBud olfactory touchSkin membrane proteins',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { membrane: 'neuron', proteins: 'axonMembrane' },
});
