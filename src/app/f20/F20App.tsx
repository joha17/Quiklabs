import { useEffect } from 'react';
import { startF20Loops, useF20 } from './store';
import { IntroScreenF20 } from './IntroScreenF20';
import { LabScreenF20 } from './LabScreenF20';
import { ReviewScreenF20 } from './ReviewScreenF20';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f20.css';

/** F20: circuitos de corriente directa en protoboard — serie, paralelo y mixtos (vigésima práctica de Física). */
export default function F20App({ onBack }: { onBack: () => void }) {
  const screen = useF20((s) => s.screen);
  const uiScale = useF20((s) => s.settings.uiScale);
  useEffect(() => startF20Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF20.getState();
    st.save();
    st.setPaused(true);
    useF20.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF20 />;
  if (screen === 'review') return <ReviewScreenF20 onBack={back} />;
  return <IntroScreenF20 onBack={back} />;
}
