import { defineSession } from './define';

export const afh03 = defineSession({
  id: 'afh03',
  code: 'AFH-03',
  group: 'muscular',
  rootSceneId: 'bodyMuscular',
  scenes: 'muscleBelly muscleFiber nmj sarcomere crossBridge exerciseBody cell glycolysis pyruvate krebs mitochondrion respChain atpSynthase proteins',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { proteins: 'crossBridge' },
});
