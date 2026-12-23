import { defineSession } from './define';

export const afh09 = defineSession({
  id: 'afh09',
  code: 'AFH-09',
  group: 'digestive',
  rootSceneId: 'bodyDigestive',
  scenes: 'giTract enzymeLab villus enterocyte liverLobule pancreasAcinus glucoseLoop nucleus transcription splicing translation aminoacids folding',
  // Procedencia de las vistas compartidas dentro de este sistema.
  parents: { nucleus: 'enterocyte', translation: 'enterocyte', folding: 'enterocyte', glucoseLoop: 'bodyDigestive' },
});
