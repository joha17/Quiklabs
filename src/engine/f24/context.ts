import { createContext, useContext } from 'react';
import type { F24Lab3D } from './F24Lab3D';

export const F24LabContext = createContext<F24Lab3D | null>(null);

export function useF24Lab(): F24Lab3D {
  const l = useContext(F24LabContext);
  if (!l) throw new Error('F24LabContext no disponible');
  return l;
}
