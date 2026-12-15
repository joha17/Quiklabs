import { createContext, useContext } from 'react';
import type { F20Lab3D } from './F20Lab3D';

export const F20LabContext = createContext<F20Lab3D | null>(null);

export function useF20Lab(): F20Lab3D {
  const l = useContext(F20LabContext);
  if (!l) throw new Error('F20LabContext no disponible');
  return l;
}
