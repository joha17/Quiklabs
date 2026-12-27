/** Avisos y subtítulos de F28 (mismo estilo que las demás prácticas). */
import { useF28 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF28() {
  const toasts = useF28((s) => s.toasts);
  const captions = useF28((s) => s.captions);
  const dismiss = useF28((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
