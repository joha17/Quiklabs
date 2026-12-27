/** Avisos y subtítulos de F12 (mismo estilo que las demás prácticas). */
import { useF12 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF12() {
  const toasts = useF12((s) => s.toasts);
  const captions = useF12((s) => s.captions);
  const dismiss = useF12((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
