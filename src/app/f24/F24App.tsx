import { useEffect } from 'react';
import { startF24Loops, useF24 } from './store';
import { IntroScreenF24 } from './IntroScreenF24';
import { LabScreenF24 } from './LabScreenF24';
import { ReviewScreenF24 } from './ReviewScreenF24';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f24.css';

/** F24: generador eléctrico — inducción en una espira giratoria (Física III, sesión 4; spec F304). */
export default function F24App({ onBack }: { onBack: () => void }) {
  const screen = useF24((s) => s.screen);
  const uiScale = useF24((s) => s.settings.uiScale);
  useEffect(() => startF24Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF24.getState();
    st.save();
    st.setPaused(true);
    useF24.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF24 />;
  if (screen === 'review') return <ReviewScreenF24 onBack={back} />;
  return <IntroScreenF24 onBack={back} />;
}
