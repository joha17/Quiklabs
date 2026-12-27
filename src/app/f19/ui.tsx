/** Avisos y subtítulos de F19 (mismo estilo que las demás prácticas). */
import { useF19 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF19() {
  const toasts = useF19((s) => s.toasts);
  const captions = useF19((s) => s.captions);
  const dismiss = useF19((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
