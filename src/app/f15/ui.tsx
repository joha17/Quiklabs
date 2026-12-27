/** Avisos y subtítulos de F15 (mismo estilo que las demás prácticas). */
import { useF15 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF15() {
  const toasts = useF15((s) => s.toasts);
  const captions = useF15((s) => s.captions);
  const dismiss = useF15((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
