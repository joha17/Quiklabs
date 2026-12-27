/** Avisos y subtítulos de la Práctica 4 (mismo estilo que las prácticas 2 y 3). */
import { useP4 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function Toasts4() {
  const toasts = useP4((s) => s.toasts);
  const captions = useP4((s) => s.captions);
  const dismiss = useP4((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
