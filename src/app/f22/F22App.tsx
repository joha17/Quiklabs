import { useEffect } from 'react';
import { startF22Loops, useF22 } from './store';
import { IntroScreenF22 } from './IntroScreenF22';
import { LabScreenF22 } from './LabScreenF22';
import { ReviewScreenF22 } from './ReviewScreenF22';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f22.css';

/** F22: fuerza magnética sobre conductores rectos y torque sobre una espira (Física III, sesión 2). */
export default function F22App({ onBack }: { onBack: () => void }) {
  const screen = useF22((s) => s.screen);
  const uiScale = useF22((s) => s.settings.uiScale);
  useEffect(() => startF22Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF22.getState();
    st.save();
    st.setPaused(true);
    useF22.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF22 />;
  if (screen === 'review') return <ReviewScreenF22 onBack={back} />;
  return <IntroScreenF22 onBack={back} />;
}
