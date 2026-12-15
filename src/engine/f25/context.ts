import { createContext, useContext } from 'react';
import type { F25Lab3D } from './F25Lab3D';

export const F25LabContext = createContext<F25Lab3D | null>(null);

export function useF25Lab(): F25Lab3D {
  const l = useContext(F25LabContext);
  if (!l) throw new Error('F25LabContext no disponible');
  return l;
}
