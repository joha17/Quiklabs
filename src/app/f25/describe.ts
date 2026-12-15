/**
 * Nombres y descripciones accesibles de F25: estado de cada aparato en palabras (fuente encendida y su modo, posición
 * del conmutador, zócalo de cada módulo y sentido del diodo y del sensor, función del multímetro y dónde están sus
 * puntas, dónde está la sonda diferencial, si el cable de la sonda de corriente está enchufado, osciloscopio encendido,
 * armado o con registros). Nunca revela la lectura que el estudiante debe tomar del instrumento (ni tensiones, ni
 * corrientes, ni tiempos).
 */
import type { F25World } from '../../simulation/f25-world/types';
import { t } from '../i18n';

export function f25NameOf(w: F25World, id: string): string {
  const k = `f25.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f25.kind.${o.kind}`) : id;
}

export const f25NameTag = (w: F25World, id: string) => f25NameOf(w, id);

export function describeObjectF25(w: F25World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f25NameOf(w, id)];
  const slot = Object.entries(w.slots).find(([, v]) => v === id)?.[0];
  switch (o.kind) {
    case 'supply':
      parts.push(w.supply.on ? t('f25.desc.on') : t('f25.desc.off'));
      parts.push(t(`f25.desc.mode_${w.supply.mode}`));
      if (w.supply.limited) parts.push(t('f25.desc.limited'));
      break;
    case 'switch':
      parts.push(t(`f25.desc.sw_${w.sw.pos}`));
      break;
    case 'resistor':
    case 'jumper':
    case 'inductor':
    case 'diode':
    case 'sensor':
      parts.push(slot ? t('f25.desc.inSlot', { slot: t(`f25.slot.${slot}`) }) : t('f25.desc.onTray'));
      if (slot && o.kind === 'diode') parts.push(w.diodeReversed ? t('f25.desc.reversed') : t('f25.desc.forward'));
      if (slot && o.kind === 'sensor') parts.push(w.senseReversed ? t('f25.desc.reversed') : t('f25.desc.forward'));
      break;
    case 'multimeter':
      parts.push(t(`f25.desc.meter_${w.meter.mode}`));
      if (!w.meter.fuseOk) parts.push(t('f25.desc.fuseBlown'));
      break;
    case 'probes':
      parts.push(t(`f25.desc.probes_${w.meter.probes}`));
      break;
    case 'diffProbe':
      parts.push(t(`f25.desc.diff_${w.scope.ch1.at}`));
      if (w.scope.ch1.at !== 'none' && w.scope.ch1.reversed) parts.push(t('f25.desc.crossed'));
      break;
    case 'currentLead':
      parts.push(w.scope.ch2.plugged ? t('f25.desc.connected') : t('f25.desc.unplugged'));
      break;
    case 'scope':
      parts.push(w.scope.on ? t('f25.desc.on') : t('f25.desc.off'));
      parts.push(t(`f25.desc.trig_${w.scope.trigger}`));
      parts.push(w.recording !== null ? t('f25.desc.recording') : w.scope.armed ? t('f25.desc.armed') : t('f25.desc.runs', { n: w.runOrder.length }));
      parts.push(w.probeZeroed ? t('f25.desc.zeroed') : t('f25.desc.notZeroed'));
      break;
  }
  return parts.join(' · ');
}
