/** Avisos y subtítulos de F05 (mismo estilo que las demás prácticas). */
import { useF05 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF05() {
  const toasts = useF05((s) => s.toasts);
  const captions = useF05((s) => s.captions);
  const dismiss = useF05((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
