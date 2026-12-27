/** Avisos y subtítulos de F21 (mismo estilo que las demás prácticas). */
import { useF21 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF21() {
  const toasts = useF21((s) => s.toasts);
  const captions = useF21((s) => s.captions);
  const dismiss = useF21((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
