import { createContext, useContext } from 'react';
import type { F30Lab3D } from './F30Lab3D';

export const F30LabContext = createContext<F30Lab3D | null>(null);

export function useF30Lab(): F30Lab3D {
  const l = useContext(F30LabContext);
  if (!l) throw new Error('F30LabContext no disponible');
  return l;
}
