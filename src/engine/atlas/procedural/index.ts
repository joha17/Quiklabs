/** Registro de escenas: cada una declara su generador; los módulos se cargan al abrir la primera escena que los usa. */
import type { Params } from '../../../simulation/atlas-world/types';
import type { Sex } from '../../../atlas/anatomy';
import type { ModelPack } from '../models';
import type { Kit, Update } from './kit';

export interface SceneCtx { params: Params; sex: Sex }
export type SceneBuilder = (k: Kit, c: SceneCtx) => Update;
/** `MODELS`: paquetes de modelos reales que usa cada vista del módulo; `MODELS_F`, los del cuerpo femenino si cambian. */
type Pack = { SCENES: Record<string, SceneBuilder>; MODELS?: Record<string, readonly ModelPack[]>; MODELS_F?: Record<string, readonly ModelPack[]> };

export const PACKS: Record<string, () => Promise<Pack>> = {
  body: () => import('./scenes/body'),
  energy: () => import('./scenes/energy'),
  resp: () => import('./scenes/resp'),
  heart: () => import('./scenes/heart'),
  neuro: () => import('./scenes/neuro'),
  senses: () => import('./scenes/senses'),
  skin: () => import('./scenes/skin'),
  bone: () => import('./scenes/bone'),
  endocrine: () => import('./scenes/endocrine'),
  immune: () => import('./scenes/immune'),
  digest: () => import('./scenes/digest'),
  urinary: () => import('./scenes/urinary'),
  repro: () => import('./scenes/repro'),
  gene: () => import('./scenes/gene'),
};
