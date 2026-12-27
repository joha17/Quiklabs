/** Avisos y subtítulos de la Práctica 10 (mismo estilo que las prácticas 2 a 6). */
import { useP10 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function Toasts10() {
  const toasts = useP10((s) => s.toasts);
  const captions = useP10((s) => s.captions);
  const dismiss = useP10((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
