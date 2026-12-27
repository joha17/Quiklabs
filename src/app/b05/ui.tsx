/** Avisos y subtítulos de la práctica B05 (mismo estilo que las prácticas 2 a 6). */
import { useB05 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsB05() {
  const toasts = useB05((s) => s.toasts);
  const captions = useB05((s) => s.captions);
  const dismiss = useB05((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
