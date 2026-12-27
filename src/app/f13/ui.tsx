/** Avisos y subtítulos de F13 (mismo estilo que las demás prácticas). */
import { useF13 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF13() {
  const toasts = useF13((s) => s.toasts);
  const captions = useF13((s) => s.captions);
  const dismiss = useF13((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
