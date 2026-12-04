import { createContext, useContext } from 'react';
import type { F13Lab3D } from './F13Lab3D';

export const F13LabContext = createContext<F13Lab3D | null>(null);

export function useF13Lab(): F13Lab3D {
  const l = useContext(F13LabContext);
  if (!l) throw new Error('F13LabContext no disponible');
  return l;
}
