/** Avisos y subtítulos de la Práctica 9 (mismo estilo que las prácticas 2 a 6). */
import { useP09 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function Toasts09() {
  const toasts = useP09((s) => s.toasts);
  const captions = useP09((s) => s.captions);
  const dismiss = useP09((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
