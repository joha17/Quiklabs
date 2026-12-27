/** Avisos y subtítulos de la práctica B08 (mismo estilo que las prácticas 2 a 6). */
import { useB08 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsB08() {
  const toasts = useB08((s) => s.toasts);
  const captions = useB08((s) => s.captions);
  const dismiss = useB08((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
