/** Avisos y subtítulos de la Práctica 8 (mismo estilo que las prácticas 2 a 6). */
import { useP08 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function Toasts08() {
  const toasts = useP08((s) => s.toasts);
  const captions = useP08((s) => s.captions);
  const dismiss = useP08((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
