import { useEffect } from 'react';
import { startF13Loops, useF13 } from './store';
import { IntroScreenF13 } from './IntroScreenF13';
import { LabScreenF13 } from './LabScreenF13';
import { ReviewScreenF13 } from './ReviewScreenF13';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f13.css';

/** F13: movimiento armónico simple — masa-resorte y péndulo (decimotercera práctica de Física). */
export default function F13App({ onBack }: { onBack: () => void }) {
  const screen = useF13((s) => s.screen);
  const uiScale = useF13((s) => s.settings.uiScale);
  useEffect(() => startF13Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF13.getState();
    st.save();
    st.setPaused(true);
    useF13.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF13 />;
  if (screen === 'review') return <ReviewScreenF13 onBack={back} />;
  return <IntroScreenF13 onBack={back} />;
}
