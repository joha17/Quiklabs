import { useEffect } from 'react';
import { startF26Loops, useF26 } from './store';
import { IntroScreenF26 } from './IntroScreenF26';
import { LabScreenF26 } from './LabScreenF26';
import { ReviewScreenF26 } from './ReviewScreenF26';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f26.css';

/** F26: oscilaciones eléctricas en un circuito LC (vigésima sexta práctica de Física, spec F306). */
export default function F26App({ onBack }: { onBack: () => void }) {
  const screen = useF26((s) => s.screen);
  const uiScale = useF26((s) => s.settings.uiScale);
  useEffect(() => startF26Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF26.getState();
    st.save();
    st.setPaused(true);
    useF26.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF26 />;
  if (screen === 'review') return <ReviewScreenF26 onBack={back} />;
  return <IntroScreenF26 onBack={back} />;
}
