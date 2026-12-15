import { useEffect } from 'react';
import { startF21Loops, useF21 } from './store';
import { IntroScreenF21 } from './IntroScreenF21';
import { LabScreenF21 } from './LabScreenF21';
import { ReviewScreenF21 } from './ReviewScreenF21';
import '../p3/p3.css';
import '../p4/p4.css';
import '../p6/p6.css';
import '../p01/p01.css';
import './f21.css';

/** F21: cartografía de campos magnéticos — imán, campo terrestre y bobina (primera práctica de Física III). */
export default function F21App({ onBack }: { onBack: () => void }) {
  const screen = useF21((s) => s.screen);
  const uiScale = useF21((s) => s.settings.uiScale);
  useEffect(() => startF21Loops(), []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);
  const back = () => {
    const st = useF21.getState();
    st.save();
    st.setPaused(true);
    useF21.setState({ screen: 'intro', modal: null, demo: null });
    onBack();
  };
  if (screen === 'lab') return <LabScreenF21 />;
  if (screen === 'review') return <ReviewScreenF21 onBack={back} />;
  return <IntroScreenF21 onBack={back} />;
}
