/** Avisos y subtítulos de F101 (mismo estilo que las demás prácticas). */
import { useF101 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF101() {
  const toasts = useF101((s) => s.toasts);
  const captions = useF101((s) => s.captions);
  const dismiss = useF101((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
