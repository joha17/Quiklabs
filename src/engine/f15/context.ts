import { createContext, useContext } from 'react';
import type { F15Lab3D } from './F15Lab3D';

export const F15LabContext = createContext<F15Lab3D | null>(null);

export function useF15Lab(): F15Lab3D {
  const l = useContext(F15LabContext);
  if (!l) throw new Error('F15LabContext no disponible');
  return l;
}
