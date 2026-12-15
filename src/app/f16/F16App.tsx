import { useEffect } from 'react';
import { startF16Loops, useF16 } from './store';
import { IntroScreenF16 } from './IntroScreenF16';
import { LabScreenF16 } from './LabScreenF16';
import { ReviewScreenF16 } from './ReviewScreenF16';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f16.css';

/** F16: movimiento armónico simple — masa-resorte y péndulo (decimotercera práctica de Física). */
export default function F16App({ onBack }: { onBack: () => void }) {
  const screen = useF16((s) => s.screen);
  const uiScale = useF16((s) => s.settings.uiScale);
  useEffect(() => startF16Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF16.getState();
    st.save();
    st.setPaused(true);
    useF16.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF16 />;
  if (screen === 'review') return <ReviewScreenF16 onBack={back} />;
  return <IntroScreenF16 onBack={back} />;
}
