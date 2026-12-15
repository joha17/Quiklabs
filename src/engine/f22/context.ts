import { createContext, useContext } from 'react';
import type { F22Lab3D } from './F22Lab3D';

export const F22LabContext = createContext<F22Lab3D | null>(null);

export function useF22Lab(): F22Lab3D {
  const l = useContext(F22LabContext);
  if (!l) throw new Error('F22LabContext no disponible');
  return l;
}
