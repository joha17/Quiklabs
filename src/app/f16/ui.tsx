/** Avisos y subtítulos de F16 (mismo estilo que las demás prácticas). */
import { useF16 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF16() {
  const toasts = useF16((s) => s.toasts);
  const captions = useF16((s) => s.captions);
  const dismiss = useF16((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
