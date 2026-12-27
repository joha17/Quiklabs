/** Avisos y subtítulos de F27 (mismo estilo que las demás prácticas). */
import { useF27 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF27() {
  const toasts = useF27((s) => s.toasts);
  const captions = useF27((s) => s.captions);
  const dismiss = useF27((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
