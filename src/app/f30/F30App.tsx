import { useEffect } from 'react';
import { startF30Loops, useF30 } from './store';
import { IntroScreenF30 } from './IntroScreenF30';
import { LabScreenF30 } from './LabScreenF30';
import { ReviewScreenF30 } from './ReviewScreenF30';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f30.css';

/** F30: difracción e interferencia con rendijas (Física III). */
export default function F30App({ onBack }: { onBack: () => void }) {
  const screen = useF30((s) => s.screen);
  const uiScale = useF30((s) => s.settings.uiScale);
  useEffect(() => startF30Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF30.getState();
    st.save();
    st.setPaused(true);
    useF30.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF30 />;
  if (screen === 'review') return <ReviewScreenF30 onBack={back} />;
  return <IntroScreenF30 onBack={back} />;
}
