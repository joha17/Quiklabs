import { defineSession } from './define';

export const afh04 = defineSession({
  id: 'afh04',
  code: 'AFH-04',
  group: 'cardiovascular',
  rootSceneId: 'bodyCardiovascular',
  scenes: 'heart circuit vesselWall bloodFlow erythrocyte hemoglobin bloodGas clot tissueCapillary wound exerciseBody',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { bloodGas: 'bloodFlow', hemoglobin: 'erythrocyte', wound: 'vesselWall', exerciseBody: 'bodyCardiovascular' },
});
