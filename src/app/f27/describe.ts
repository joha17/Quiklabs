/**
 * Nombres y descripciones accesibles de F27: estado de cada aparato en palabras (generador encendido, forma de onda y
 * salida, zócalo de cada módulo, fila del cable, llave, función del multímetro y dónde están sus puntas, puntas del
 * osciloscopio y su masa, compensación del LCR). Nunca revela la lectura que el estudiante debe tomar del instrumento
 * (ni tensiones, ni corrientes, ni fases, ni valores medidos de los componentes).
 */
import type { F27World } from '../../simulation/f27-world/types';
import { t } from '../i18n';

export function f27NameOf(w: F27World, id: string): string {
  const k = `f27.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f27.kind.${o.kind}`) : id;
}

export const f27NameTag = (w: F27World, id: string) => f27NameOf(w, id);

export function describeObjectF27(w: F27World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f27NameOf(w, id)];
  const slot = Object.entries(w.slots).find(([, v]) => v === id)?.[0];
  switch (o.kind) {
    case 'generator':
      parts.push(w.gen.tripped ? t('f27.desc.tripped') : w.gen.on ? t('f27.desc.on') : t('f27.desc.off'));
      parts.push(t(`f27.desc.mode_${w.gen.mode}`));
      parts.push(t(`f27.desc.out_${w.gen.outZ}`));
      break;
    case 'lead':
      parts.push(t('f27.desc.atRow', { row: w.lead }));
      break;
    case 'key':
      parts.push(w.key ? t('f27.desc.keyDown') : t('f27.desc.keyUp'));
      break;
    case 'resistor':
    case 'inductor':
    case 'jumper':
    case 'capacitor':
      parts.push(slot ? t('f27.desc.inSlot', { slot: t(`f27.slot.${slot}`) }) : w.lcr.part === id ? t('f27.desc.inLcr') : t('f27.desc.onTray'));
      if (w.parts[id]?.burned) parts.push(t('f27.desc.burned'));
      break;
    case 'lcr':
      parts.push(w.lcr.zeroed ? t('f27.desc.zeroed') : t('f27.desc.notZeroed'));
      parts.push(w.lcr.part ? t('f27.desc.lcrHolds', { part: f27NameOf(w, w.lcr.part) }) : t('f27.desc.lcrEmpty'));
      break;
    case 'multimeter':
      parts.push(t(`f27.desc.meter_${w.meter.mode}`));
      break;
    case 'leads':
      parts.push(t(`f27.desc.leads_${w.meter.leads}`));
      break;
    case 'scopeProbe': {
      const ch = id === 'ch1p' ? 'ch1' : 'ch2';
      parts.push(w.scope[ch].tip === 'none' ? t('f27.desc.unplugged') : t('f27.desc.atPost', { post: w.scope[ch].tip }));
      if (w.scope[ch].x10) parts.push(t('f27.desc.x10'));
      break;
    }
    case 'groundClip':
      parts.push(w.scope.ground === 'none' ? t('f27.desc.unplugged') : t('f27.desc.atPost', { post: w.scope.ground }));
      break;
    case 'scope':
      parts.push(t(`f27.desc.trig_${w.scope.trigger}`));
      if (w.scope.inv) parts.push(t('f27.desc.inverted'));
      parts.push(w.recording !== null ? t('f27.desc.recording') : w.scope.armed ? t('f27.desc.armed') : t('f27.desc.runs', { n: w.runOrder.length }));
      break;
  }
  return parts.join(' · ');
}
