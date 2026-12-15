import { useEffect } from 'react';
import { startF25Loops, useF25 } from './store';
import { IntroScreenF25 } from './IntroScreenF25';
import { LabScreenF25 } from './LabScreenF25';
import { ReviewScreenF25 } from './ReviewScreenF25';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f25.css';

/** F25: capacitancia, dieléctricos y transitorios RC (decimoctava práctica de Física). */
export default function F25App({ onBack }: { onBack: () => void }) {
  const screen = useF25((s) => s.screen);
  const uiScale = useF25((s) => s.settings.uiScale);
  useEffect(() => startF25Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF25.getState();
    st.save();
    st.setPaused(true);
    useF25.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF25 />;
  if (screen === 'review') return <ReviewScreenF25 onBack={back} />;
  return <IntroScreenF25 onBack={back} />;
}
