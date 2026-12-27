/** Avisos y subtítulos de la Práctica 7 (mismo estilo que las prácticas 2 a 6). */
import { useP07 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function Toasts07() {
  const toasts = useP07((s) => s.toasts);
  const captions = useP07((s) => s.captions);
  const dismiss = useP07((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
