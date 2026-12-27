/** Avisos y subtítulos de F24 (mismo estilo que las demás prácticas). */
import { useF24 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF24() {
  const toasts = useF24((s) => s.toasts);
  const captions = useF24((s) => s.captions);
  const dismiss = useF24((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
