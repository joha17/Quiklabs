/** Avisos y subtítulos de F18 (mismo estilo que las demás prácticas). */
import { useF18 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF18() {
  const toasts = useF18((s) => s.toasts);
  const captions = useF18((s) => s.captions);
  const dismiss = useF18((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
