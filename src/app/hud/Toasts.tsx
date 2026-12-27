import { useLab } from '../store';
import { LabToasts } from '../common/chrome';

export function Toasts() {
  const toasts = useLab((s) => s.toasts);
  const captions = useLab((s) => s.captions);
  const dismiss = useLab((s) => s.dismissToast);
  return <LabToasts toasts={toasts} captions={captions} onDismiss={dismiss} />;
}
