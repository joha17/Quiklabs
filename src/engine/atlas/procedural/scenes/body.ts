/** Vistas corporales: el mismo cuerpo de referencia con las capas de cada sistema. */
import type { SystemId } from '../../../../atlas/anatomy';
import { buildBody, type BodyOptions } from '../bodyModel';
import type { ModelPack } from '../../models';
import type { SceneBuilder } from '..';

const view = (systems: SystemId[], o: Partial<BodyOptions> = {}): SceneBuilder => (k, c) => buildBody(k, { systems, sex: c.sex, ...o });

export const SCENES: Record<string, SceneBuilder> = {
  bodyIntegumentary: view(['integumentary'], { skin: 'solid' }),
  thermoBody: view(['integumentary'], { skin: 'solid', through: ['hypothalamus'] }),
  bodySkeletal: view(['skeletal']),
  bodyMuscular: view(['muscular', 'skeletal'], { skin: 'none' }),
  bodyCardiovascular: view(['cardiovascular']),
  bodyNervous: view(['nervous']),
  bodyEndocrine: view(['endocrine']),
  bodyLymphatic: view(['lymphatic']),
  bodyRespiratory: view(['respiratory']),
  bodyDigestive: view(['digestive']),
  bodyUrinary: view(['urinary', 'cardiovascular']),
  bodyReproductive: view(['reproductive', 'urinary']),
  planes: view([], { skin: 'solid', variant: 'planes' }),
  cavities: view(['skeletal'], { variant: 'cavities' }),
  exerciseBody: view(['muscular', 'cardiovascular', 'respiratory', 'skeletal', 'integumentary'], { skin: 'none', coarse: 2.08, through: ['heart', 'lungR', 'lungL'] }),
};

const ALL = ['skin', 'bones', 'muscles', 'vessels', 'brain', 'viscera'] as const;
export const MODELS: Record<string, readonly ModelPack[]> = {
  bodyIntegumentary: ['skin'],
  thermoBody: ['skin', 'brain'],
  bodySkeletal: ['skin', 'bones'],
  bodyMuscular: ['bones', 'muscles'],
  bodyCardiovascular: ['skin', 'vessels'],
  bodyNervous: ['skin', 'brain'],
  bodyEndocrine: ['skin', 'brain', 'viscera'],
  bodyLymphatic: ['skin', 'viscera'],
  bodyRespiratory: ['skin', 'viscera'],
  bodyDigestive: ['skin', 'viscera'],
  bodyUrinary: ['skin', 'vessels', 'viscera'],
  bodyReproductive: ['skin', 'viscera'],
  planes: ['skin'],
  cavities: ['skin', 'bones'],
  exerciseBody: ALL,
};
/** Con cuerpo femenino la piel es otra malla; cejas, uñas y cabello siguen en el paquete común y solo hacen falta con piel opaca (el ejercicio no dibuja la piel). */
const SOLID = ['bodyIntegumentary', 'thermoBody', 'planes'];
export const MODELS_F: Record<string, readonly ModelPack[]> = Object.fromEntries(Object.entries(MODELS).map(([id, l]) => [id, l.flatMap((p): ModelPack[] => (p !== 'skin' || id === 'exerciseBody' ? [p] : SOLID.includes(id) ? ['skin', 'skinF'] : ['skinF']))]));
