/** Avisos y subtítulos de F20 (mismo estilo que las demás prácticas). */
import { useF20 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF20() {
  const toasts = useF20((s) => s.toasts);
  const captions = useF20((s) => s.captions);
  const dismiss = useF20((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
