import { createContext, useContext } from 'react';
import type { F19Lab3D } from './F19Lab3D';

export const F19LabContext = createContext<F19Lab3D | null>(null);

export function useF19Lab(): F19Lab3D {
  const l = useContext(F19LabContext);
  if (!l) throw new Error('F19LabContext no disponible');
  return l;
}
