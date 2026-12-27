/** Avisos y subtítulos de F08 (mismo estilo que las demás prácticas). */
import { useF08 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF08() {
  const toasts = useF08((s) => s.toasts);
  const captions = useF08((s) => s.captions);
  const dismiss = useF08((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
