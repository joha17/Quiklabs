/** Avisos y subtítulos de F29 (mismo estilo que las demás prácticas). */
import { useF29 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF29() {
  const toasts = useF29((s) => s.toasts);
  const captions = useF29((s) => s.captions);
  const dismiss = useF29((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
