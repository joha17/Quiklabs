import { useEffect } from 'react';
import { startF29Loops, useF29 } from './store';
import { IntroScreenF29 } from './IntroScreenF29';
import { LabScreenF29 } from './LabScreenF29';
import { ReviewScreenF29 } from './ReviewScreenF29';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f29.css';

/** F29: óptica geométrica — reflexión, refracción y espejos esféricos. */
export default function F29App({ onBack }: { onBack: () => void }) {
  const screen = useF29((s) => s.screen);
  const uiScale = useF29((s) => s.settings.uiScale);
  useEffect(() => startF29Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF29.getState();
    st.save();
    st.setPaused(true);
    useF29.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF29 />;
  if (screen === 'review') return <ReviewScreenF29 onBack={back} />;
  return <IntroScreenF29 onBack={back} />;
}
