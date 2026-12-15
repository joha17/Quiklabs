/**
 * Nombres y descripciones accesibles de F22: estado de cada aparato en palabras (salida encendida o apagada, cables
 * enchufados, placa montada y trabada, imanes, sonda conectada y en cero, electroimán, goniómetro trabado, pieza
 * montada). Nunca revela la lectura que el estudiante debe tomar del instrumento (ni corrientes, ni masas, ni campos,
 * ni fuerzas).
 */
import type { F22World, LeadId } from '../../simulation/f22-world/types';
import { contactF22 } from '../../simulation/f22-world/world';
import { plateInGap } from '../../simulation/f22-world/geometry';
import { t } from '../i18n';

export function f22NameOf(w: F22World, id: string): string {
  const k = `f22.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f22.kind.${o.kind}`) : id;
}

export const f22NameTag = (w: F22World, id: string) => f22NameOf(w, id);

export function describeObjectF22(w: F22World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f22NameOf(w, id)];
  const on = (b: boolean) => (b ? t('f22.desc.connected') : t('f22.desc.unplugged'));
  switch (o.kind) {
    case 'source':
      parts.push(w.source.output ? t('f22.desc.outputOn') : t('f22.desc.outputOff'));
      parts.push(t('f22.desc.polarity', { p: w.source.polarity > 0 ? '+' : '−' }));
      if (w.source.tripped) parts.push(t('f22.desc.tripped'));
      break;
    case 'ammeter':
      parts.push(t('f22.desc.range', { r: `${w.params.ammeter.ranges[w.ammeter.rangeIdx]} A` }));
      break;
    case 'leads':
      for (const l of ['red', 'black', 'blue'] as LeadId[]) {
        const L = w.leads[l];
        parts.push(`${t(`f22.term.${l}`)}: ${L.to ? t(`f22.term.${L.to}`) : t('f22.desc.free')}${L.to && !L.tight ? ` (${t('f22.desc.looseLead')})` : ''}`);
      }
      break;
    case 'balance':
      parts.push(w.balance.tared ? t('f22.desc.tared') : t('f22.desc.notZeroed'));
      break;
    case 'magnets':
      parts.push(t('f22.desc.pairs', { n: w.magnets.n }));
      if (w.magnets.flipped) parts.push(t('f22.desc.flipped'));
      break;
    case 'stand':
      parts.push(plateInGap(w) ? t('f22.desc.inGap') : t('f22.desc.raised'));
      if (contactF22(w) > 0) parts.push(t('f22.desc.rubbing'));
      break;
    case 'plate':
      if (!w.stand.plate) parts.push(t('f22.desc.noPlate'));
      else {
        parts.push(t(`f22.term.${w.stand.plate}`));
        parts.push(w.stand.clamped ? t('f22.desc.clamped') : t('f22.desc.unclamped'));
      }
      break;
    case 'teslameter':
      parts.push(on(w.probe.connected));
      parts.push(w.probe.zeroed ? t('f22.desc.zeroed') : t('f22.desc.notZeroed'));
      parts.push(t('f22.desc.range', { r: `${w.params.probe.ranges[w.probe.rangeIdx]} T` }));
      break;
    case 'probe':
      parts.push(t(`f22.term.${w.probe.at}`));
      if (w.probe.flipped) parts.push(t('f22.desc.flipped'));
      break;
    case 'electromagnet':
    case 'fieldctl':
      parts.push(w.em.on ? t('f22.desc.emOn') : t('f22.desc.emOff'));
      break;
    case 'goniometer':
      parts.push(w.stage.locked ? t('f22.desc.locked') : t('f22.desc.unlocked'));
      parts.push(w.stage.mount ? t(`f22.term.${w.stage.mount}`) : t('f22.desc.noMount'));
      break;
    case 'fsensor':
      parts.push(on(w.fsensor.connected));
      parts.push(w.fsensor.zeroed ? t('f22.desc.zeroed') : t('f22.desc.notZeroed'));
      break;
    case 'rod':
    case 'loop':
      parts.push(w.stage.mount === o.kind ? t('f22.desc.mounted') : t('f22.desc.onRack'));
      break;
  }
  return parts.join(' · ');
}
