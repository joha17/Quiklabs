import { createContext, useContext } from 'react';
import type { F29Lab3D } from './F29Lab3D';

export const F29LabContext = createContext<F29Lab3D | null>(null);

export function useF29Lab(): F29Lab3D {
  const l = useContext(F29LabContext);
  if (!l) throw new Error('F29LabContext no disponible');
  return l;
}
