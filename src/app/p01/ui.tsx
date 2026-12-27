/** Avisos y subtítulos de la Práctica 1 (mismo estilo que las prácticas 2 a 6). */
import { useP01 } from './store';
import { LabToasts } from '../common/chrome';

export { Modal, HoldButton, fmtTime } from '../common/ui';

export function Toasts01() {
  const toasts = useP01((s) => s.toasts);
  const captions = useP01((s) => s.captions);
  const dismiss = useP01((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
