/** Avisos y subtítulos de la práctica B07 (mismo estilo que las prácticas 2 a 6). */
import { useB07 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsB07() {
  const toasts = useB07((s) => s.toasts);
  const captions = useB07((s) => s.captions);
  const dismiss = useB07((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
