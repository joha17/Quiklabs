/** Avisos y subtítulos de la Práctica 5 (mismo estilo que las prácticas 2 a 4). */
import { useP5 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function Toasts5() {
  const toasts = useP5((s) => s.toasts);
  const captions = useP5((s) => s.captions);
  const dismiss = useP5((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
