/** Avisos y subtítulos de F14 (mismo estilo que las demás prácticas). */
import { useF14 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF14() {
  const toasts = useF14((s) => s.toasts);
  const captions = useF14((s) => s.captions);
  const dismiss = useF14((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
