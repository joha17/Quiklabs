/** Avisos y subtítulos de F22 (mismo estilo que las demás prácticas). */
import { useF22 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF22() {
  const toasts = useF22((s) => s.toasts);
  const captions = useF22((s) => s.captions);
  const dismiss = useF22((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
