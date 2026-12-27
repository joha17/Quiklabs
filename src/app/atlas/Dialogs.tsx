/** Diálogos: ayuda, ajustes y comparación de dos estados. */
import type { ReactNode } from 'react';
import { PROCESSES } from '../../atlas/processes';
import { CC_BY, MODEL_CREDITS } from '../../atlas/sources';
import type { AtlasWorld } from '../../simulation/atlas-world/types';
import { observe } from '../../simulation/atlas-world/world';
import { Modal } from '../common/ui';
import { t, tList } from '../i18n';
import { OBS } from '../../atlas/params';
import type { Settings } from './persistence';
import { reduced, useAtlas } from './store';
import { bioTimeText, num, obsName, paramName, paramText, processName, readingText, stagesOf, u, unitName } from './texts';

export function Dialogs({ onLeave }: { onLeave: () => void }) {
  const dialog = useAtlas((s) => s.dialog);
  const close = () => useAtlas.getState().set({ dialog: null });
  if (dialog === 'help') return <Modal title={u('help')} onClose={close}><Help /><Foot onClose={close} /></Modal>;
  if (dialog === 'settings') return <Modal title={u('settings')} onClose={close}><SettingsForm onLeave={onLeave} /><Foot onClose={close} /></Modal>;
  if (dialog === 'compare') return <Modal title={u('compare')} onClose={close}><Compare /><Foot onClose={close} /></Modal>;
  return null;
}
const Foot = ({ onClose }: { onClose: () => void }) => <div className="foot"><button type="button" className="a-btn a-primary" onClick={onClose}>{u('close')}</button></div>;

function Help() {
  const keys = tList('atlas.ui.keys') as unknown as Array<[string, string]>;
  return (
    <div className="a-help">
      <ul>{tList('atlas.ui.helpTips').map((x) => <li key={x}>{x}</li>)}</ul>
      <h3>{u('keyboard')}</h3>
      <table className="a-table"><tbody>{keys.map(([k, d]) => <tr key={k}><th scope="row"><kbd>{k}</kbd></th><td>{d}</td></tr>)}</tbody></table>
      <h3>{u('aboutModels')}</h3>
      <p>{u('aboutText')}</p>
      <h3>{u('credits')}</h3>
      <ul>{MODEL_CREDITS.map((c) => <li key={c.text}>{u(c.text)} <a href={c.url} target="_blank" rel="noreferrer">{new URL(c.url).hostname}</a></li>)}</ul>
      <p>{u('creditsChanges')} <a href={CC_BY} target="_blank" rel="noreferrer">{u('license')}</a></p>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="a-set"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}

function SettingsForm({ onLeave }: { onLeave: () => void }) {
  const s = useAtlas();
  const c = s.settings;
  const set = (p: Partial<Settings>) => s.setSettings(p);
  return (
    <div className="a-settings">
      <Row label={u('quality')} hint={u('qualityHint')}><select value={c.quality} onChange={(e) => set({ quality: e.target.value as Settings['quality'] })}>{['AUTO', 'HIGH', 'MEDIUM', 'LOW'].map((q) => <option key={q} value={q}>{u(`qualityOpt.${q}`)}</option>)}</select></Row>
      <Row label={u('labelsTitle')}><select value={c.labels} onChange={(e) => set({ labels: e.target.value as Settings['labels'] })}>{['all', 'selected', 'none'].map((q) => <option key={q} value={q}>{u(`labels.${q}`)}</option>)}</select></Row>
      <Row label={u('theme')}><select value={c.theme} onChange={(e) => set({ theme: e.target.value as Settings['theme'] })}>{['dark', 'light'].map((q) => <option key={q} value={q}>{u(`themeOpt.${q}`)}</option>)}</select></Row>
      <Row label={u('reduced')} hint={u('reducedHint')}><input type="checkbox" role="switch" checked={reduced(s)} onChange={(e) => set({ reducedMotion: e.target.checked })} /></Row>
      <div className="a-tools">
        <button type="button" className="a-btn" onClick={() => { s.enterSession(s.sessionId, false); }}>{u('startOver')}</button>
        <button type="button" className="a-btn" onClick={onLeave}>{u('leave')}</button>
      </div>
      <p className="a-hint">{u('saved')}</p>
    </div>
  );
}

function Compare() {
  const { a, b } = useAtlas((s) => s.compare);
  const open = useAtlas((s) => s.openState);
  if (!a || !b) return <p>{u('compareHint')}</p>;
  const same = a.processId === b.processId;
  const head = (w: AtlasWorld) => `${processName(w.processId!)}: ${stagesOf(w.processId!, w.params)[w.model!.stage]?.n ?? ''} (${bioTimeText(w)!.time})`;
  const ra = new Map(observe(a).map((r) => [r.id, r]));
  const rb = new Map(observe(b).map((r) => [r.id, r]));
  const obs = [...new Set([...ra.keys(), ...rb.keys()])];
  const pars = [...new Set([...PROCESSES[a.processId!].params, ...PROCESSES[b.processId!].params])];
  const diff = (id: string) => {
    const x = ra.get(id)?.value;
    const y = rb.get(id)?.value;
    return typeof x === 'number' && typeof y === 'number' ? `${y - x > 0 ? '+' : ''}${num(y - x, OBS[id].d)} ${unitName(OBS[id].unit)}` : x === y ? '=' : '≠';
  };
  return (
    <div className="a-compare">
      {!same && <p className="a-hint">{u('compareMixed')}</p>}
      <table className="a-table">
        <thead><tr><th scope="col">{u('reading')}</th><th scope="col">A<small>{head(a)}</small></th><th scope="col">B<small>{head(b)}</small></th><th scope="col">{u('change')}</th></tr></thead>
        <tbody>
          {pars.filter((p) => a.params[p] !== b.params[p]).map((p) => <tr key={p} className="is-par"><th scope="row">{paramName(p)}</th><td>{p in a.params ? paramText(p, a.params[p]) : '—'}</td><td>{p in b.params ? paramText(p, b.params[p]) : '—'}</td><td>{u('isParam')}</td></tr>)}
          {obs.map((id) => <tr key={id}><th scope="row">{obsName(id)}</th><td>{ra.has(id) ? readingText(ra.get(id)!) : '—'}</td><td>{rb.has(id) ? readingText(rb.get(id)!) : '—'}</td><td>{diff(id)}</td></tr>)}
        </tbody>
      </table>
      <div className="a-tools"><button type="button" className="a-btn" onClick={() => open('a')}>{u('goA')}</button><button type="button" className="a-btn" onClick={() => open('b')}>{u('goB')}</button></div>
      <p className="sr-only">{t('atlas.ui.compare')}</p>
    </div>
  );
}
