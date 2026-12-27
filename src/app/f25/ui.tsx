/** Avisos y subtítulos de F25 (mismo estilo que las demás prácticas). */
import { useF25 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF25() {
  const toasts = useF25((s) => s.toasts);
  const captions = useF25((s) => s.captions);
  const dismiss = useF25((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
