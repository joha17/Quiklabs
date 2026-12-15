import { useEffect } from 'react';
import { startF28Loops, useF28 } from './store';
import { IntroScreenF28 } from './IntroScreenF28';
import { LabScreenF28 } from './LabScreenF28';
import { ReviewScreenF28 } from './ReviewScreenF28';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f28.css';

/** F28: movimiento armónico simple — masa-resorte y péndulo (decimotercera práctica de Física). */
export default function F28App({ onBack }: { onBack: () => void }) {
  const screen = useF28((s) => s.screen);
  const uiScale = useF28((s) => s.settings.uiScale);
  useEffect(() => startF28Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF28.getState();
    st.save();
    st.setPaused(true);
    useF28.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF28 />;
  if (screen === 'review') return <ReviewScreenF28 onBack={back} />;
  return <IntroScreenF28 onBack={back} />;
}
