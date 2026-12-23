/** Catálogo de modelos científicos del atlas, por identificador. */
import type { ProcessModel } from '../atlas-world/types';
import * as circulation from './circulation';
import * as neuro from './neuro';
import * as endocrine from './endocrine';
import * as tissue from './tissue';
import * as cell from './cell';
import * as genetics from './genetics';
import { journey } from './journey';

const isModel = (x: unknown): x is ProcessModel => !!x && typeof x === 'object' && 'stepMut' in x && 'observe' in x;

export const MODELS: Record<string, ProcessModel> = Object.fromEntries(
  [circulation, neuro, endocrine, tissue, cell, genetics, { journey }]
    .flatMap((m) => Object.values(m) as unknown[])
    .filter(isModel)
    .map((m) => [m.id, m]),
);
