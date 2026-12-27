/** Avisos y subtítulos de F26 (mismo estilo que las demás prácticas). */
import { useF26 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF26() {
  const toasts = useF26((s) => s.toasts);
  const captions = useF26((s) => s.captions);
  const dismiss = useF26((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
