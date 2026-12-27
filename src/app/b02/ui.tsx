/** Avisos y subtítulos de la práctica B02 (mismo estilo que las prácticas 2 a 6). */
import { useB02 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsB02() {
  const toasts = useB02((s) => s.toasts);
  const captions = useB02((s) => s.captions);
  const dismiss = useB02((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
