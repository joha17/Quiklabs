/** Avisos y subtítulos de F102 (mismo estilo que las demás prácticas). */
import { useF102 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF102() {
  const toasts = useF102((s) => s.toasts);
  const captions = useF102((s) => s.captions);
  const dismiss = useF102((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
