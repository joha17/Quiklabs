import { createContext, useContext } from 'react';
import type { F14Lab3D } from './F14Lab3D';

export const F14LabContext = createContext<F14Lab3D | null>(null);

export function useF14Lab(): F14Lab3D {
  const l = useContext(F14LabContext);
  if (!l) throw new Error('F14LabContext no disponible');
  return l;
}
