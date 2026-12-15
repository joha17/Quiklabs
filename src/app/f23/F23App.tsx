import { useEffect } from 'react';
import { startF23Loops, useF23 } from './store';
import { IntroScreenF23 } from './IntroScreenF23';
import { LabScreenF23 } from './LabScreenF23';
import { ReviewScreenF23 } from './ReviewScreenF23';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f23.css';

/** F23: inducción electromagnética — imán en movimiento y bobina (Física III, sesión 3). */
export default function F23App({ onBack }: { onBack: () => void }) {
  const screen = useF23((s) => s.screen);
  const uiScale = useF23((s) => s.settings.uiScale);
  useEffect(() => startF23Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF23.getState();
    st.save();
    st.setPaused(true);
    useF23.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF23 />;
  if (screen === 'review') return <ReviewScreenF23 onBack={back} />;
  return <IntroScreenF23 onBack={back} />;
}
