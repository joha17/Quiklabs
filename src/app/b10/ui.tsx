/** Avisos y subtítulos de la práctica B10 (mismo estilo que las prácticas 2 a 6). */
import { useB10 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsB10() {
  const toasts = useB10((s) => s.toasts);
  const captions = useB10((s) => s.captions);
  const dismiss = useB10((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
