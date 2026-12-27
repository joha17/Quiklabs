/** Avisos y subtítulos de F23 (mismo estilo que las demás prácticas). */
import { useF23 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF23() {
  const toasts = useF23((s) => s.toasts);
  const captions = useF23((s) => s.captions);
  const dismiss = useF23((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
