import { useEffect } from 'react';
import { startF14Loops, useF14 } from './store';
import { IntroScreenF14 } from './IntroScreenF14';
import { LabScreenF14 } from './LabScreenF14';
import { ReviewScreenF14 } from './ReviewScreenF14';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f14.css';

/** F14: movimiento armónico simple — masa-resorte y péndulo (decimotercera práctica de Física). */
export default function F14App({ onBack }: { onBack: () => void }) {
  const screen = useF14((s) => s.screen);
  const uiScale = useF14((s) => s.settings.uiScale);
  useEffect(() => startF14Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF14.getState();
    st.save();
    st.setPaused(true);
    useF14.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF14 />;
  if (screen === 'review') return <ReviewScreenF14 onBack={back} />;
  return <IntroScreenF14 onBack={back} />;
}
