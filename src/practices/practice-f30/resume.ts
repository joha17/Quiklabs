/**
 * Restauración segura de un intento de F30 (§16, `sanitizeOnResume`): el obturador queda cerrado, el barrido en curso
 * se corta y la mano suelta lo que tenía. El tiempo no avanzó con la app cerrada. Función pura compartida por la
 * aplicación y la repetición del intento.
 */
import type { F30World } from '../../simulation/f30-world/types';

export function sanitizeOnResumeF30(w: F30World): void {
  w.source.shutterOpen = false;
  if (w.scanning !== null) {
    const run = w.runs[w.scanning];
    if (run) {
      run.tEnd = w.timeS;
      if (!run.flags.includes('PARTIAL')) run.flags.push('PARTIAL');
    }
    w.scanning = null;
  }
  if (w.single.place === 'hand') w.single.place = 'case';
  if (w.double.place === 'hand') w.double.place = 'case';
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
