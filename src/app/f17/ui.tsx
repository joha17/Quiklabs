/** Avisos y subtítulos de F17 (mismo estilo que las demás prácticas). */
import { useF17 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF17() {
  const toasts = useF17((s) => s.toasts);
  const captions = useF17((s) => s.captions);
  const dismiss = useF17((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
