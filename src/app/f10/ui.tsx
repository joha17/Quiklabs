/** Avisos y subtítulos de F10 (mismo estilo que las demás prácticas). */
import { useF10 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF10() {
  const toasts = useF10((s) => s.toasts);
  const captions = useF10((s) => s.captions);
  const dismiss = useF10((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
