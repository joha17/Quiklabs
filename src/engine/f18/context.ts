import { createContext, useContext } from 'react';
import type { F18Lab3D } from './F18Lab3D';

export const F18LabContext = createContext<F18Lab3D | null>(null);

export function useF18Lab(): F18Lab3D {
  const l = useContext(F18LabContext);
  if (!l) throw new Error('F18LabContext no disponible');
  return l;
}
