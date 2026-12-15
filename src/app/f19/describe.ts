/**
 * Nombres y descripciones accesibles de F19: estado de cada aparato en palabras (protoboard trabada o suelta,
 * componentes en la protoboard o en su pinza y dónde, salida de la fuente encendida o apagada y en qué modo, selector
 * de cada multímetro, cero y calibración, puntas enchufadas, termopar). Nunca revela la lectura que el estudiante debe
 * tomar del instrumento (ni tensiones, ni corrientes, ni resistencias, ni temperaturas).
 */
import { COMP_IDS, type CompId, type F19World, type MeterId, type TipId } from '../../simulation/f19-world/types';
import { HOT_CLOSE_F19 } from '../../simulation/f19-world/world';
import { t } from '../i18n';

export function f19NameOf(w: F19World, id: string): string {
  const k = `f19.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f19.kind.${o.kind}`) : id;
}

export const f19NameTag = (w: F19World, id: string) => f19NameOf(w, id);

/** Lugar legible de una punta (agujero, borne o pinza). */
export function placeName(at: string | null): string {
  if (!at) return t('f19.desc.parked');
  if (at.startsWith('X:')) {
    const [, c, leg] = at.split(':');
    return t('f19.desc.socket', { comp: t(`f19.obj.${c}`), leg: leg.toUpperCase() });
  }
  const k = `f19.place.${at}`;
  return t(k) !== k ? t(k) : at;
}

const tipsOf = (prefix: string): TipId[] => (['psP', 'psN', 'm1R', 'm1K', 'm2R', 'm2K', 'j1a', 'j1b', 'j2a', 'j2b', 'j3a', 'j3b'] as TipId[]).filter((x) => x.startsWith(prefix));

export function describeObjectF19(w: F19World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f19NameOf(w, id)];
  const tips = (ts: TipId[]) => ts.map((x) => `${t(`f19.tip.${x}`)}: ${placeName(w.tips[x])}`).join(', ');
  switch (o.kind) {
    case 'board': {
      parts.push(w.board.secured ? t('f19.desc.secured') : t('f19.desc.loose'));
      const on = COMP_IDS.filter((c) => w.comps[c].at).map((c) => `${t(`f19.obj.${c}`)} (${w.comps[c].at!.a}–${w.comps[c].at!.b})`);
      parts.push(on.length ? on.join(', ') : t('f19.desc.empty'));
      break;
    }
    case 'supply':
      parts.push(w.supply.out ? t('f19.desc.outputOn') : t('f19.desc.outputOff'));
      if (w.supply.out && w.supply.mode === 'CC') parts.push(t('f19.desc.cc'));
      if (w.supply.tilted) parts.push(t('f19.desc.tilted'));
      break;
    case 'resistor':
    case 'lamp': {
      const c = w.comps[id as CompId];
      parts.push(c.at ? t('f19.desc.onBoard', { a: c.at.a, b: c.at.b }) : t('f19.desc.inTray'));
      if (c.tC > HOT_CLOSE_F19) parts.push(t('f19.desc.hot'));
      if (c.burnt) parts.push(t('f19.desc.burnt'));
      else if (c.drift !== 1) parts.push(t('f19.desc.drifted'));
      break;
    }
    case 'meter': {
      const mid: MeterId = id === 'mm2' ? 'm2' : 'm1';
      const m = w.meters[mid];
      parts.push(t(`f19.dial.${m.dial}`));
      parts.push(m.calibrated ? t('f19.desc.calibrated') : t('f19.desc.uncalibrated'));
      if (m.zeroedOhm || m.zeroedA) parts.push(t('f19.desc.zeroed'));
      if (m.rate === 'slow') parts.push(t('f19.desc.slow'));
      if (!m.fuseOk) parts.push(t('f19.desc.fuseBlown'));
      parts.push(tips(tipsOf(mid)));
      break;
    }
    case 'thermocouple':
      parts.push(w.thermo.on ? t('f19.desc.on') : t('f19.desc.off'));
      parts.push(w.thermo.clip ? t(`f19.desc.clip_${w.thermo.spot}`, { comp: t(`f19.obj.${w.thermo.clip}`) }) : t('f19.desc.unclipped'));
      break;
    case 'lead':
      parts.push(tips(tipsOf('ps')));
      break;
    case 'jumper':
      parts.push(tips(tipsOf('j')));
      break;
    case 'tray':
      parts.push(COMP_IDS.filter((c) => !w.comps[c].at).map((c) => t(`f19.obj.${c}`)).join(', ') || t('f19.desc.empty'));
      break;
  }
  return parts.join(' · ');
}
