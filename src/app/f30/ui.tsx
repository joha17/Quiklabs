/** Avisos y subtítulos de F30 (mismo estilo que las demás prácticas). */
import { useF30 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF30() {
  const toasts = useF30((s) => s.toasts);
  const captions = useF30((s) => s.captions);
  const dismiss = useF30((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
