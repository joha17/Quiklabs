/** Avisos y subtítulos de la práctica B01 (mismo estilo que las prácticas 2 a 6). */
import { useB01 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsB01() {
  const toasts = useB01((s) => s.toasts);
  const captions = useB01((s) => s.captions);
  const dismiss = useB01((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
