import { createContext, useContext } from 'react';
import type { F28Lab3D } from './F28Lab3D';

export const F28LabContext = createContext<F28Lab3D | null>(null);

export function useF28Lab(): F28Lab3D {
  const l = useContext(F28LabContext);
  if (!l) throw new Error('F28LabContext no disponible');
  return l;
}
