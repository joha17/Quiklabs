/** Avisos y subtítulos de la práctica B09 (mismo estilo que las prácticas 2 a 6). */
import { useB09 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsB09() {
  const toasts = useB09((s) => s.toasts);
  const captions = useB09((s) => s.captions);
  const dismiss = useB09((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
