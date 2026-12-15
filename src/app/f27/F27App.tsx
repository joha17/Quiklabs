import { useEffect } from 'react';
import { startF27Loops, useF27 } from './store';
import { IntroScreenF27 } from './IntroScreenF27';
import { LabScreenF27 } from './LabScreenF27';
import { ReviewScreenF27 } from './ReviewScreenF27';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f27.css';

/** F27: circuito RLC serie, resonancia y amortiguamiento (Física III, sesión 7). */
export default function F27App({ onBack }: { onBack: () => void }) {
  const screen = useF27((s) => s.screen);
  const uiScale = useF27((s) => s.settings.uiScale);
  useEffect(() => startF27Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF27.getState();
    st.save();
    st.setPaused(true);
    useF27.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF27 />;
  if (screen === 'review') return <ReviewScreenF27 onBack={back} />;
  return <IntroScreenF27 onBack={back} />;
}
