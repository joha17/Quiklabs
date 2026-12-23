/** Herramientas de la vista sobre el visor: etiquetas, corte, desmontaje, modelo corporal, encuadre y acercamiento. */
import { useEffect, useRef, useState } from 'react';
import { SCENES } from '../../atlas/structures';
import { CUT_DEFAULT, type CutAxis, type CutState } from '../../engine/atlas/clipping';
import { t } from '../i18n';
import { Icon, type IconName } from './Icon';
import { useAtlas } from './store';
import { num, partName, u } from './texts';

type Pop = 'cut' | 'explode' | null;
const NEXT = { all: 'selected', selected: 'none', none: 'all' } as const;
const BODY = new Set(['organism', 'system', 'organ']);

export function ActionPanel() {
  const s = useAtlas();
  const [pop, setPop] = useState<Pop>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setPop(null), [s.sceneId]);
  useEffect(() => {
    if (!pop) return;
    const off = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setPop(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPop(null); e.stopImmediatePropagation(); } };
    document.addEventListener('pointerdown', off);
    window.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', off); window.removeEventListener('keydown', esc, true); };
  }, [pop]);
  const cut = s.cut === undefined ? s.sceneCut : s.cut;
  const kit = s.stage?.atlas.kit;
  const depends = SCENES[s.sceneId].depends === 'sex' || SCENES[s.sceneId].scale === 'organism';
  const changed = s.hidden.length + s.ghosted.length > 0 || !!s.isolated;
  const B = (p: { icon: IconName; label: string; text?: string; on?: boolean; pop?: Pop; onClick: () => void }) => (
    <button type="button" className="a-btn" aria-pressed={p.pop ? undefined : p.on} aria-expanded={p.pop ? pop === p.pop : undefined} aria-label={p.label} title={p.label} data-on={p.on} onClick={p.onClick}><Icon name={p.icon} />{p.text && <span>{p.text}</span>}</button>
  );
  return (
    <div className="a-bar" ref={ref}>
      <div className="a-bar-row" role="toolbar" aria-label={u('viewTools')}>
        {B({ icon: 'label', label: u(`labels.${s.settings.labels}`), text: u('labelsShort'), on: s.settings.labels !== 'none', onClick: () => s.setSettings({ labels: NEXT[s.settings.labels] }) })}
        {B({ icon: 'cut', label: u('cut'), text: u('cut'), on: !!cut, pop: 'cut', onClick: () => setPop(pop === 'cut' ? null : 'cut') })}
        {B({ icon: 'explode', label: u('explode'), text: u('explode'), on: s.explode > 0 || s.drag, pop: 'explode', onClick: () => setPop(pop === 'explode' ? null : 'explode') })}
        {depends && B({ icon: 'body', label: u('bodyModel', { n: t(`atlas.option.${s.settings.sex}`) }), text: t(`atlas.option.${s.settings.sex}`), onClick: () => { const sex = s.settings.sex === 'f' ? 'm' : 'f'; s.setSettings({ sex }); if (s.world.params.sex) { s.command({ type: 'setParam', id: 'sex', value: sex }); s.restart(); } } })}
        {changed && B({ icon: 'eye', label: u('showEverything'), text: u('showEverything'), onClick: s.showAll })}
      </div>
      {pop === 'cut' && <CutPop cut={cut} onChange={s.setCut} body={BODY.has(SCENES[s.sceneId].scale)} />}
      {pop === 'explode' && (
        <div className="a-pop" role="group" aria-label={u('explode')}>
          <label>{u('separate')} <b>{num(s.explode * 100)} %</b><input type="range" min={0} max={1} step={0.02} value={s.explode} onChange={(e) => s.setExplode(Number(e.target.value))} /></label>
          <label className="a-check"><input type="checkbox" role="switch" checked={s.drag} onChange={(e) => s.set({ drag: e.target.checked })} /> {u('dragPieces')}</label>
          <p className="a-hint">{u('dragHint')}</p>
          <button type="button" className="a-btn" disabled={!s.explode && !Object.keys(s.world.pieces[s.sceneId] ?? {}).length} onClick={() => { s.setExplode(0); s.command({ type: 'restorePieces', sceneId: s.sceneId }); }}>{u('putAllBack')}</button>
          {s.hidden.length > 0 && <div className="a-rel"><h3>{u('hiddenParts')}</h3><ul>{s.hidden.map((x) => <li key={x}><button type="button" className="a-link" onClick={() => s.toggleHidden(x)}>{partName(x)}</button></li>)}</ul></div>}
          {!kit && <p>…</p>}
        </div>
      )}
    </div>
  );
}

function CutPop({ cut, onChange, body }: { cut: CutState | null; onChange: (c: CutState | null) => void; body: boolean }) {
  const kinds: Array<CutAxis | 'none'> = ['none', 'x', 'z', 'y', 'free'];
  const c = cut ?? CUT_DEFAULT;
  return (
    <div className="a-pop" role="group" aria-label={u('cut')}>
      <fieldset className="a-seg">
        <legend className="sr-only">{u('cut')}</legend>
        {kinds.map((k) => (
          <label key={k} className={(cut?.axis ?? 'none') === k ? 'is-on' : ''}>
            <input type="radio" name="atlas-cut" checked={(cut?.axis ?? 'none') === k} onChange={() => onChange(k === 'none' ? null : { ...c, axis: k })} />{u(`cutKind.${k === 'none' || k === 'free' || body ? k : `${k}2`}`)}
          </label>
        ))}
      </fieldset>
      {cut && (
        <>
          <label>{u('cutAt')}<input type="range" min={-1} max={1} step={0.01} value={cut.at} onChange={(e) => onChange({ ...cut, at: Number(e.target.value) })} /></label>
          {cut.axis === 'free' && (
            <>
              <label>{u('cutAz')} <b>{num(cut.az)}°</b><input type="range" min={-180} max={180} step={1} value={cut.az} onChange={(e) => onChange({ ...cut, az: Number(e.target.value) })} /></label>
              <label>{u('cutEl')} <b>{num(cut.el)}°</b><input type="range" min={-90} max={90} step={1} value={cut.el} onChange={(e) => onChange({ ...cut, el: Number(e.target.value) })} /></label>
            </>
          )}
          <button type="button" className="a-btn" onClick={() => onChange({ ...cut, flip: !cut.flip })}>{u('cutFlip')}</button>
        </>
      )}
    </div>
  );
}
