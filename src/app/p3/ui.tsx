/**
 * Piezas de interfaz de la Práctica 3 con el mismo comportamiento y estilo que las de la Práctica 2:
 * diálogo modal accesible (foco atrapado, Esc), botón de acción mantenida y avisos/subtítulos.
 */
import { useP3 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function Toasts3() {
  const toasts = useP3((s) => s.toasts);
  const captions = useP3((s) => s.captions);
  const dismiss = useP3((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
