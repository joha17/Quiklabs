/** Avisos y subtítulos de F103 (mismo estilo que las demás prácticas). */
import { useF103 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF103() {
  const toasts = useF103((s) => s.toasts);
  const captions = useF103((s) => s.captions);
  const dismiss = useF103((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
