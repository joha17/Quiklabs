import { createContext, useContext } from 'react';
import type { F26Lab3D } from './F26Lab3D';

export const F26LabContext = createContext<F26Lab3D | null>(null);

export function useF26Lab(): F26Lab3D {
  const l = useContext(F26LabContext);
  if (!l) throw new Error('F26LabContext no disponible');
  return l;
}
