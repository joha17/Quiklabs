/**
 * Nombres y descripciones accesibles de F29: estado de cada aparato en palabras (fuente encendida o apagada con su
 * rendija y filtro, disco trabado o suelto, elemento sobre el disco con o sin tornillo, cara del bloque hacia la
 * fuente, fotómetro conectado con o sin cero, espejo montado y diafragma, carros apretados u holgados). Nunca revela
 * la lectura que el estudiante debe tomar del instrumento (ni ángulos, ni potencias, ni posiciones).
 */
import type { F29World } from '../../simulation/f29-world/types';
import { t } from '../i18n';

export function f29NameOf(w: F29World, id: string): string {
  const k = `f29.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f29.kind.${o.kind}`) : id;
}

export const f29NameTag = (w: F29World, id: string) => f29NameOf(w, id);

export function describeObjectF29(w: F29World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f29NameOf(w, id)];
  const pl = w.platform;
  const d = w.detector;
  const b = w.bench;
  const clamp = (on: boolean) => (on ? t('f29.desc.clamped') : t('f29.desc.free'));
  switch (o.kind) {
    case 'lamp':
      parts.push(w.lamp.on ? t('f29.desc.lampOn') : t('f29.desc.lampOff'));
      parts.push(t(`f29.desc.slit_${w.lamp.slit}`));
      parts.push(t(`f29.desc.filter_${w.lamp.filter}`));
      if (w.lamp.interlocked) parts.push(t('f29.desc.interlocked'));
      break;
    case 'platform':
      parts.push(pl.locked ? t('f29.desc.locked') : t('f29.desc.unlocked'));
      parts.push(pl.item === 'none' ? t('f29.desc.empty') : t(`f29.desc.item_${pl.item}`));
      break;
    case 'planeMirror':
    case 'block':
      if (w.damaged[id]) parts.push(t('f29.desc.damaged'));
      if (o.support === 'platform01') {
        parts.push(pl.screwed ? t('f29.desc.screwed') : t('f29.desc.unscrewed'));
        if (o.kind === 'block') parts.push(t(`f29.desc.face_${pl.orient}`));
      } else parts.push(o.support === 'hand' ? t('f29.desc.inHand') : t('f29.desc.inCase'));
      break;
    case 'detector':
      parts.push(d.connected ? t('f29.desc.connected') : t('f29.desc.unplugged'));
      if (d.reversed) parts.push(t('f29.desc.reversed'));
      break;
    case 'meter':
      parts.push(d.on ? t('f29.desc.on') : t('f29.desc.off'));
      parts.push(t(`f29.desc.range_${d.range}`));
      parts.push(d.zeroedRange === d.range ? t('f29.desc.zeroed') : t('f29.desc.notZeroed'));
      break;
    case 'mirrorHolder':
      parts.push(b.mounted === 'none' ? t('f29.desc.empty') : t(`f29.desc.mounted_${b.mounted}`));
      parts.push(t(`f29.desc.aperture_${b.aperture}`));
      parts.push(clamp(b.carriages.mirror.clamped));
      break;
    case 'screen':
      parts.push(clamp(b.carriages.screen.clamped));
      break;
    case 'objectLamp':
      parts.push(b.objLampOn ? t('f29.desc.lampOn') : t('f29.desc.lampOff'));
      parts.push(clamp(b.carriages.object.clamped));
      break;
    case 'sphericalMirror':
    case 'lens':
      parts.push(o.support === 'holder01' ? t('f29.desc.inHolder') : o.support === 'hand' ? t('f29.desc.inHand') : t('f29.desc.inCase'));
      break;
  }
  return parts.join(' · ');
}
