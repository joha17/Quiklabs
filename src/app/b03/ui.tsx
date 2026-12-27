/** Avisos y subtítulos de la práctica B03 (mismo estilo que las prácticas 2 a 6). */
import { useB03 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsB03() {
  const toasts = useB03((s) => s.toasts);
  const captions = useB03((s) => s.captions);
  const dismiss = useB03((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
