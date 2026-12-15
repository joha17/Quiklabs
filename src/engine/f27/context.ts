import { createContext, useContext } from 'react';
import type { F27Lab3D } from './F27Lab3D';

export const F27LabContext = createContext<F27Lab3D | null>(null);

export function useF27Lab(): F27Lab3D {
  const l = useContext(F27LabContext);
  if (!l) throw new Error('F27LabContext no disponible');
  return l;
}
