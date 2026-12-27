/** Avisos y subtítulos de la práctica B04 (mismo estilo que las prácticas 2 a 6). */
import { useB04 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsB04() {
  const toasts = useB04((s) => s.toasts);
  const captions = useB04((s) => s.captions);
  const dismiss = useB04((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
