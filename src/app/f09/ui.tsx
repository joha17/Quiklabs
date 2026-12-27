/** Avisos y subtítulos de F09 (mismo estilo que las demás prácticas). */
import { useF09 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF09() {
  const toasts = useF09((s) => s.toasts);
  const captions = useF09((s) => s.captions);
  const dismiss = useF09((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
