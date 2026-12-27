/** Avisos y subtítulos de la práctica B06 (mismo estilo que las prácticas 2 a 6). */
import { useB06 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsB06() {
  const toasts = useB06((s) => s.toasts);
  const captions = useB06((s) => s.captions);
  const dismiss = useB06((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
