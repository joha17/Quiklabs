/** Avisos y subtítulos de F07 (mismo estilo que las demás prácticas). */
import { useF07 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF07() {
  const toasts = useF07((s) => s.toasts);
  const captions = useF07((s) => s.captions);
  const dismiss = useF07((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
