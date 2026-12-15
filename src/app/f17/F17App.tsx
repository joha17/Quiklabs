import { useEffect } from 'react';
import { startF17Loops, useF17 } from './store';
import { IntroScreenF17 } from './IntroScreenF17';
import { LabScreenF17 } from './LabScreenF17';
import { ReviewScreenF17 } from './ReviewScreenF17';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f17.css';

/** F17: movimiento armónico simple — masa-resorte y péndulo (decimotercera práctica de Física). */
export default function F17App({ onBack }: { onBack: () => void }) {
  const screen = useF17((s) => s.screen);
  const uiScale = useF17((s) => s.settings.uiScale);
  useEffect(() => startF17Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF17.getState();
    st.save();
    st.setPaused(true);
    useF17.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF17 />;
  if (screen === 'review') return <ReviewScreenF17 onBack={back} />;
  return <IntroScreenF17 onBack={back} />;
}
