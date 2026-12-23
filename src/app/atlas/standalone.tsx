/** Atlas por sí solo (`atlas.html`, `npm run build:atlas`): sin cuenta, sin API y sin el resto de los laboratorios. */
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../i18n';
import '../styles.css';
import { isAtlasId, type AtlasId } from '../../labs/registry';
import { AtlasApp } from './AtlasApp';

const fromHash = (): AtlasId | null => {
  const h = location.hash.replace(/^#\/?/, '');
  return isAtlasId(h) ? h : null;
};
const navigate = (id: AtlasId | null) => { location.hash = id ?? ''; };

function Standalone() {
  const [session, setSession] = useState(fromHash);
  useEffect(() => {
    const on = () => setSession(fromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return <AtlasApp session={session} navigate={navigate} />;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Standalone /></StrictMode>);
