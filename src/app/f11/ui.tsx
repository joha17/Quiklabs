/** Avisos y subtítulos de F11 (mismo estilo que las demás prácticas). */
import { useF11 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF11() {
  const toasts = useF11((s) => s.toasts);
  const captions = useF11((s) => s.captions);
  const dismiss = useF11((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
