import { defineSession } from './define';

export const afh06 = defineSession({
  id: 'afh06',
  code: 'AFH-06',
  group: 'endocrine',
  rootSceneId: 'bodyEndocrine',
  scenes: 'hormoneSignal glucoseLoop thyroidLoop stressLoop waterLoop calciumLoop pancreasAcinus ovaryCycle thermoBody',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { pancreasAcinus: 'glucoseLoop', ovaryCycle: 'bodyEndocrine' },
});
