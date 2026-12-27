/** Avisos y subtítulos de la Práctica 6 (mismo estilo que las prácticas 2 a 5). */
import { useP6 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function Toasts6() {
  const toasts = useP6((s) => s.toasts);
  const captions = useP6((s) => s.captions);
  const dismiss = useP6((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
