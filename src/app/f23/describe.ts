/**
 * Nombres y descripciones accesibles de F23: estado de cada aparato en palabras (carro quieto o rodando, clip, imán en
 * el carro o en la mano, guarda, bobina en su asiento o en el portabobinas, normal invertida, tornillo, puntas, carga,
 * registrador grabando). Nunca revela la lectura que el estudiante debe tomar del instrumento (ni tensiones, ni
 * rapideces, ni resistencias).
 */
import type { CoilId, F23World } from '../../simulation/f23-world/types';
import { cartMovingF23 } from '../../simulation/f23-world/world';
import { t } from '../i18n';
export function f23NameOf(w: F23World, id: string): string {
  const k = `f23.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f23.kind.${o.kind}`) : id;
}

export const f23NameTag = (w: F23World, id: string) => f23NameOf(w, id);

export function describeObjectF23(w: F23World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f23NameOf(w, id)];
  const on = (b: boolean) => (b ? t('f23.desc.connected') : t('f23.desc.unplugged'));
  switch (o.kind) {
    case 'cart':
      parts.push(cartMovingF23(w) ? (w.cart.held ? t('f23.desc.inHand') : t('f23.desc.rolling')) : t('f23.desc.still'));
      parts.push(w.cart.clip ? t('f23.desc.clipOn') : t('f23.desc.clipOff'));
      break;
    case 'magnet':
      parts.push(t(`f23.desc.magnet_${w.magnet.on}`));
      if (w.magnet.on === 'cart') parts.push(w.magnet.flipped ? t('f23.desc.southPlusX') : t('f23.desc.northPlusX'));
      parts.push(w.magnet.keeper ? t('f23.desc.keeperOn') : t('f23.desc.keeperOff'));
      break;
    case 'coil': {
      const c = w.coils[id as CoilId];
      parts.push(t(`f23.desc.coil_${c.at}`));
      if (c.at === 'mid' || c.at === 'end') parts.push(c.reversed ? t('f23.desc.reversed') : t('f23.desc.normalPlusX'));
      const leads = (['red', 'black'] as const).filter((p) => w.probes[p].coil === id).map((p) => t(`f23.desc.probe_${p}`));
      if (leads.length) parts.push(leads.join(', '));
      if (w.load.coil === id) parts.push(t('f23.desc.loadOn'));
      break;
    }
    case 'stand': {
      const seat = id === 'stand_mid' ? 'mid' : 'end';
      parts.push(w.seats[seat].screwed ? t('f23.desc.screwed') : t('f23.desc.loose'));
      break;
    }
    case 'encoder':
      parts.push(on(w.encoder.connected));
      parts.push(w.encoder.dir > 0 ? t('f23.desc.dirPlus') : t('f23.desc.dirMinus'));
      break;
    case 'logger':
      parts.push(w.logger.on ? t('f23.desc.on') : t('f23.desc.off'));
      parts.push(t('f23.desc.range', { v: w.params.volt.ranges[w.logger.rangeIdx] }));
      parts.push(t('f23.desc.rate', { hz: w.logger.rateHz }));
      parts.push(w.logger.zeroed ? t('f23.desc.zeroed') : t('f23.desc.notZeroed'));
      parts.push(w.recording !== null ? t('f23.desc.recording') : t('f23.desc.runs', { n: w.runOrder.length }));
      break;
    case 'probes':
      for (const p of ['red', 'black'] as const) {
        const pr = w.probes[p];
        parts.push(pr.coil ? t('f23.desc.probeAt', { probe: t(`f23.desc.probe_${p}`), coil: pr.coil.slice(-1), term: pr.term }) : t('f23.desc.probeFree', { probe: t(`f23.desc.probe_${p}`) }));
      }
      break;
    case 'load': {
      const s = w.load.setting;
      parts.push(s === 'open' ? t('f23.desc.loadOpen') : s === 0 ? t('f23.desc.loadShort') : t('f23.desc.loadR', { r: s }));
      parts.push(w.load.coil ? t('f23.desc.loadTo', { coil: w.load.coil.slice(-1) }) : t('f23.desc.unplugged'));
      break;
    }
    case 'ohmmeter':
      parts.push(w.ohm.nulled ? t('f23.desc.nulled') : t('f23.desc.notNulled'));
      break;
  }
  return parts.join(' · ');
}
