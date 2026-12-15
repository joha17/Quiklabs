import { useEffect } from 'react';
import { startF19Loops, useF19 } from './store';
import { IntroScreenF19 } from './IntroScreenF19';
import { LabScreenF19 } from './LabScreenF19';
import { ReviewScreenF19 } from './ReviewScreenF19';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f19.css';

/** F19: movimiento armónico simple — masa-resorte y péndulo (decimotercera práctica de Física). */
export default function F19App({ onBack }: { onBack: () => void }) {
  const screen = useF19((s) => s.screen);
  const uiScale = useF19((s) => s.settings.uiScale);
  useEffect(() => startF19Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF19.getState();
    st.save();
    st.setPaused(true);
    useF19.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF19 />;
  if (screen === 'review') return <ReviewScreenF19 onBack={back} />;
  return <IntroScreenF19 onBack={back} />;
}
