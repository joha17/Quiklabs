import { defineSession } from './define';

export const afh10 = defineSession({
  id: 'afh10',
  code: 'AFH-10',
  group: 'urinary',
  rootSceneId: 'bodyUrinary',
  scenes: 'kidney nephron glomerulus tubuleCell tubuleSecretion concentration bladder waterLoop diffusion membrane proteins',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { waterLoop: 'bodyUrinary', diffusion: 'tubuleCell', membrane: 'tubuleCell' },
});
