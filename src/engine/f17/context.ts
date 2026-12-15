import { createContext, useContext } from 'react';
import type { F17Lab3D } from './F17Lab3D';

export const F17LabContext = createContext<F17Lab3D | null>(null);

export function useF17Lab(): F17Lab3D {
  const l = useContext(F17LabContext);
  if (!l) throw new Error('F17LabContext no disponible');
  return l;
}
