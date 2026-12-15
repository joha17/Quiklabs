/**
 * Nombres y descripciones accesibles de F26: estado de cada aparato en palabras (fuente encendida y su modo, posición
 * del conmutador, ranura de cada módulo y polaridad del capacitor, función del multímetro y dónde están sus puntas,
 * puntas del osciloscopio y su masa, carro trabado o libre, lámina, galga, batería, electrómetro con o sin cero y
 * calibración). Nunca revela la lectura que el estudiante debe tomar del instrumento (ni tensiones, ni tiempos, ni
 * cargas, ni separaciones).
 */
import type { F26World } from '../../simulation/f26-world/types';
import { t } from '../i18n';

export function f26NameOf(w: F26World, id: string): string {
  const k = `f26.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f26.kind.${o.kind}`) : id;
}

export const f26NameTag = (w: F26World, id: string) => f26NameOf(w, id);

export function describeObjectF26(w: F26World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f26NameOf(w, id)];
  const on = (b: boolean) => (b ? t('f26.desc.connected') : t('f26.desc.unplugged'));
  const slot = Object.entries(w.slots).find(([, v]) => v === id)?.[0];
  switch (o.kind) {
    case 'supply':
      parts.push(w.supply.on ? t('f26.desc.on') : t('f26.desc.off'));
      parts.push(t(`f26.desc.mode_${w.supply.mode}`));
      if (w.supply.limited) parts.push(t('f26.desc.limited'));
      break;
    case 'switch':
      parts.push(t(`f26.desc.sw_${w.sw.pos}`));
      if (w.sw.key) parts.push(t('f26.desc.keyDown'));
      break;
    case 'resistor':
    case 'jumper':
    case 'capacitor':
      parts.push(slot ? t('f26.desc.inSlot', { slot: t(`f26.slot.${slot}`) }) : t('f26.desc.onTray'));
      if (o.kind === 'capacitor' && slot && w.caps[id]?.polarized) parts.push(w.capReversed ? t('f26.desc.reversed') : t('f26.desc.forward'));
      if (w.caps[id]?.damaged) parts.push(t('f26.desc.damaged'));
      break;
    case 'multimeter':
      parts.push(t(`f26.desc.meter_${w.meter.mode}`));
      if (!w.meter.fuseOk) parts.push(t('f26.desc.fuseBlown'));
      break;
    case 'probes':
      parts.push(t(`f26.desc.probes_${w.meter.probes}`));
      break;
    case 'scopeProbe': {
      const ch = id === 'ch1p' ? 'ch1' : 'ch2';
      parts.push(w.scope[ch].tip === 'none' ? t('f26.desc.unplugged') : t('f26.desc.atPost', { post: w.scope[ch].tip }));
      break;
    }
    case 'groundClip':
      parts.push(w.scope.ground === 'none' ? t('f26.desc.unplugged') : t('f26.desc.atPost', { post: w.scope.ground }));
      break;
    case 'scope':
      parts.push(t(`f26.desc.trig_${w.scope.trigger}`));
      parts.push(w.recording !== null ? t('f26.desc.recording') : w.scope.armed ? t('f26.desc.armed') : t('f26.desc.runs', { n: w.runOrder.length }));
      break;
    case 'plates':
      parts.push(w.plates.locked ? t('f26.desc.locked') : t('f26.desc.free'));
      parts.push(w.plates.zeroed ? t('f26.desc.zeroed') : t('f26.desc.notZeroed'));
      if (Math.abs(w.plates.tiltDeg) >= 0.5) parts.push(t('f26.desc.tilted'));
      break;
    case 'slab':
      parts.push(w.plates.slabF >= 0.999 ? t('f26.desc.slabIn') : w.plates.slabF > 0 ? t('f26.desc.slabPartial') : t('f26.desc.slabOut'));
      break;
    case 'feeler':
      parts.push(w.plates.feeler ? t('f26.desc.feelerIn') : t('f26.desc.feelerOut'));
      break;
    case 'battery':
      parts.push(on(w.plates.battery));
      break;
    case 'electrometer':
      parts.push(on(w.elec.connected));
      parts.push(w.elec.zeroed ? t('f26.desc.zeroed') : t('f26.desc.notZeroed'));
      parts.push(w.elec.calibrated ? t('f26.desc.calibrated') : t('f26.desc.uncalibrated'));
      break;
    case 'refcap':
      parts.push(on(w.elec.refOn));
      break;
  }
  return parts.join(' · ');
}
