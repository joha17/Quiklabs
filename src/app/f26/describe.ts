/**
 * Nombres y descripciones accesibles de F26: estado de cada aparato en palabras (fuente encendida, palancas S1 y S2,
 * barrera, zócalo de cada módulo, presillas y tornillos, polaridad del electrolítico, función del multímetro y dónde
 * están sus puntas, punta del CH1 y su masa, pinza de corriente con su sentido y su cero). Nunca revela la lectura que
 * el estudiante debe tomar del instrumento (ni tensiones, ni tiempos, ni corrientes).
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
  const slot = Object.entries(w.slots).find(([, v]) => v === id)?.[0];
  const yes = (b: boolean, k1: string, k0: string) => t(b ? k1 : k0);
  switch (o.kind) {
    case 'supply':
      parts.push(yes(w.supply.on, 'f26.desc.on', 'f26.desc.off'));
      if (w.supply.ovp) parts.push(t('f26.desc.ovp'));
      break;
    case 'switch':
      parts.push(yes(w.sw.s1, 'f26.desc.s1On', 'f26.desc.s1Off'));
      parts.push(yes(w.sw.s2, 'f26.desc.s2On', 'f26.desc.s2Off'));
      if (w.sw.key) parts.push(t('f26.desc.keyDown'));
      break;
    case 'board':
      parts.push(yes(w.clips, 'f26.desc.clipsOn', 'f26.desc.clipsOff'));
      parts.push(yes(w.screws, 'f26.desc.screwsOn', 'f26.desc.screwsOff'));
      break;
    case 'capacitor':
    case 'inductor':
      parts.push(slot ? t('f26.desc.inSlot', { slot: t(`f26.slot.${slot}`) }) : t('f26.desc.onTray'));
      if (o.kind === 'capacitor' && slot && w.caps[id]?.polarized) parts.push(yes(w.capReversed, 'f26.desc.reversed', 'f26.desc.forward'));
      if (w.caps[id]?.damaged || w.inds[id]?.damaged) parts.push(t('f26.desc.damaged'));
      break;
    case 'multimeter':
      parts.push(t(`f26.desc.meter_${w.meter.mode}`));
      parts.push(yes(w.meter.nulled, 'f26.desc.nulled', 'f26.desc.notNulled'));
      break;
    case 'probes':
      parts.push(t(`f26.desc.probes_${w.meter.probes}`));
      break;
    case 'scopeProbe':
      parts.push(w.scope.ch1.tip === 'none' ? t('f26.desc.unplugged') : t('f26.desc.atPost', { post: w.scope.ch1.tip }));
      break;
    case 'groundClip':
      parts.push(w.scope.ground === 'none' ? t('f26.desc.unplugged') : t('f26.desc.atPost', { post: w.scope.ground }));
      break;
    case 'clamp':
      parts.push(t('f26.desc.clampAt', { at: t(`f26.clampAt.${w.clamp.at}`) }));
      parts.push(w.clamp.dir === 1 ? t('f26.desc.arrowFwd') : t('f26.desc.arrowRev'));
      parts.push(yes(w.clamp.zeroed, 'f26.desc.zeroed', 'f26.desc.notZeroed'));
      break;
    case 'scope':
      parts.push(yes(w.scope.on, 'f26.desc.on', 'f26.desc.off'));
      parts.push(t(`f26.desc.trig_${w.scope.trigger}`));
      parts.push(w.recording !== null ? t('f26.desc.recording') : w.scope.armed ? t('f26.desc.armed') : t('f26.desc.runs', { n: w.runOrder.length }));
      break;
  }
  return parts.join(' · ');
}
