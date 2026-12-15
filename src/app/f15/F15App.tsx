import { useEffect } from 'react';
import { startF15Loops, useF15 } from './store';
import { IntroScreenF15 } from './IntroScreenF15';
import { LabScreenF15 } from './LabScreenF15';
import { ReviewScreenF15 } from './ReviewScreenF15';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f15.css';

/** F15: movimiento armónico simple — masa-resorte y péndulo (decimotercera práctica de Física). */
export default function F15App({ onBack }: { onBack: () => void }) {
  const screen = useF15((s) => s.screen);
  const uiScale = useF15((s) => s.settings.uiScale);
  useEffect(() => startF15Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF15.getState();
    st.save();
    st.setPaused(true);
    useF15.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF15 />;
  if (screen === 'review') return <ReviewScreenF15 onBack={back} />;
  return <IntroScreenF15 onBack={back} />;
}
