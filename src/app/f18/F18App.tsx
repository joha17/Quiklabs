import { useEffect } from 'react';
import { startF18Loops, useF18 } from './store';
import { IntroScreenF18 } from './IntroScreenF18';
import { LabScreenF18 } from './LabScreenF18';
import { ReviewScreenF18 } from './ReviewScreenF18';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f18.css';

/** F18: capacitancia, dieléctricos y transitorios RC (decimoctava práctica de Física). */
export default function F18App({ onBack }: { onBack: () => void }) {
  const screen = useF18((s) => s.screen);
  const uiScale = useF18((s) => s.settings.uiScale);
  useEffect(() => startF18Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF18.getState();
    st.save();
    st.setPaused(true);
    useF18.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF18 />;
  if (screen === 'review') return <ReviewScreenF18 onBack={back} />;
  return <IntroScreenF18 onBack={back} />;
}
