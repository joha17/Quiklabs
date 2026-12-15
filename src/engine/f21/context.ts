import { createContext, useContext } from 'react';
import type { F21Lab3D } from './F21Lab3D';

export const F21LabContext = createContext<F21Lab3D | null>(null);

export function useF21Lab(): F21Lab3D {
  const l = useContext(F21LabContext);
  if (!l) throw new Error('F21LabContext no disponible');
  return l;
}
