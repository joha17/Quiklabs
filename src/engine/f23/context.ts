import { createContext, useContext } from 'react';
import type { F23Lab3D } from './F23Lab3D';

export const F23LabContext = createContext<F23Lab3D | null>(null);

export function useF23Lab(): F23Lab3D {
  const l = useContext(F23LabContext);
  if (!l) throw new Error('F23LabContext no disponible');
  return l;
}
