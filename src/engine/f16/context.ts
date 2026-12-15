import { createContext, useContext } from 'react';
import type { F16Lab3D } from './F16Lab3D';

export const F16LabContext = createContext<F16Lab3D | null>(null);

export function useF16Lab(): F16Lab3D {
  const l = useContext(F16LabContext);
  if (!l) throw new Error('F16LabContext no disponible');
  return l;
}
