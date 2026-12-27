/** Avisos y subtítulos de F04 (mismo estilo que las demás prácticas). */
import { useF04 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function ToastsF04() {
  const toasts = useF04((s) => s.toasts);
  const captions = useF04((s) => s.captions);
  const dismiss = useF04((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
