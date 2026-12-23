import { defineSession } from './define';

export const afh08 = defineSession({
  id: 'afh08',
  code: 'AFH-08',
  group: 'respiratory',
  rootSceneId: 'bodyRespiratory',
  scenes: 'lungs alveolus oxygenPath bloodGas hemoglobin tissueCapillary cell mitochondrion glycolysis pyruvate krebs respChain atpSynthase circuit exerciseBody diffusion',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { circuit: 'bodyRespiratory', tissueCapillary: 'circuit', cell: 'tissueCapillary', diffusion: 'alveolus', exerciseBody: 'bodyRespiratory' },
});
