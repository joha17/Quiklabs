import { defineSession } from './define';

export const afh07 = defineSession({
  id: 'afh07',
  code: 'AFH-07',
  group: 'lymphatic',
  rootSceneId: 'bodyLymphatic',
  scenes: 'lymphCapillary lymphNode inflammation phagocyte immuneResponse wound',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { wound: 'inflammation' },
});
