/**
 * Nombres y descripciones accesibles de F30: estado de cada aparato en palabras (láser encendido u obturado, módulo de
 * la torreta, qué hay en el portamuestras, pantalla trabada o suelta, detector conectado o invertido, fotómetro con o
 * sin cero, barrido en curso, luces). Nunca revela la lectura que el estudiante debe tomar (ni anchos, ni distancias,
 * ni posiciones de mínimos).
 */
import type { F30World } from '../../simulation/f30-world/types';
import { scanningF30 } from '../../simulation/f30-world/world';
import { t } from '../i18n';

export function f30NameOf(w: F30World, id: string): string {
  const k = `f30.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f30.kind.${o.kind}`) : id;
}

export const f30NameTag = (w: F30World, id: string) => f30NameOf(w, id);

const placeKey = (p: 'case' | 'holder' | 'hand') => `f30.desc.place_${p}`;

export function describeObjectF30(w: F30World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f30NameOf(w, id)];
  switch (o.kind) {
    case 'laser':
      parts.push(w.source.on ? t('f30.desc.laserOn') : t('f30.desc.laserOff'));
      parts.push(w.source.shutterOpen ? t('f30.desc.shutterOpen') : t('f30.desc.shutterClosed'));
      parts.push(t('f30.desc.module', { m: t(`f30.module.${w.source.module}`) }));
      break;
    case 'holder':
      parts.push(t(`f30.desc.holder_${w.holder.module}`));
      break;
    case 'single':
      parts.push(t(placeKey(w.single.place)));
      break;
    case 'double':
      parts.push(t(placeKey(w.double.place)));
      break;
    case 'screen':
      parts.push(w.screen.locked ? t('f30.desc.locked') : t('f30.desc.unlocked'));
      break;
    case 'detector':
      parts.push(w.det.connected ? t('f30.desc.connected') : t('f30.desc.unplugged'));
      if (w.det.reversed) parts.push(t('f30.desc.reversed'));
      break;
    case 'meter':
      parts.push(w.meter.on ? t('f30.desc.meterOn') : t('f30.desc.meterOff'));
      if (w.meter.on) parts.push(w.meter.zeroed ? t('f30.desc.zeroed') : t('f30.desc.notZeroed'));
      parts.push(scanningF30(w) ? t('f30.desc.scanning') : t('f30.desc.runs', { n: w.runOrder.length }));
      if (w.meter.slow) parts.push(t('f30.desc.slow'));
      break;
    case 'lights':
      parts.push(w.lights.on ? t('f30.desc.lightsOn') : t('f30.desc.lightsOff'));
      break;
    default:
      break;
  }
  return parts.join(' · ');
}
