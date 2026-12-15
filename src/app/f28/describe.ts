/**
 * Nombres y descripciones accesibles de F28: estado de cada aparato en palabras (lámpara encendida, rendija tapada,
 * mesa trabada, detector encendido con o sin ceros, simulador abierto, perfil, fuente del riel, sensor con tapa,
 * polarizadores y filtro montados, luces de la sala). Nunca revela la lectura que el estudiante debe tomar del
 * instrumento (ni ángulos, ni cuentas, ni iluminancias).
 */
import type { F28World } from '../../simulation/f28-world/types';
import { t } from '../i18n';

export function f28NameOf(w: F28World, id: string): string {
  const k = `f28.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f28.kind.${o.kind}`) : id;
}

export const f28NameTag = (w: F28World, id: string) => f28NameOf(w, id);

export function describeObjectF28(w: F28World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f28NameOf(w, id)];
  const onOff = (b: boolean) => (b ? t('f28.desc.on') : t('f28.desc.off'));
  switch (o.kind) {
    case 'hglamp':
      parts.push(onOff(w.hg.on));
      parts.push(w.hg.seated ? t('f28.desc.seated') : t('f28.desc.aside'));
      break;
    case 'slit':
      parts.push(t('f28.desc.slit', { um: w.spectro.slitUm }));
      parts.push(w.spectro.shutter ? t('f28.desc.covered') : t('f28.desc.open'));
      break;
    case 'grating':
      parts.push(w.spectro.tableLocked ? t('f28.desc.locked') : t('f28.desc.unlocked'));
      break;
    case 'readout':
      parts.push(onOff(w.spectro.power));
      parts.push(t('f28.desc.gain', { g: w.spectro.gain }));
      parts.push(w.spectro.darkZeroed ? t('f28.desc.darkZeroed') : t('f28.desc.noDark'));
      parts.push(w.spectro.encZeroed ? t('f28.desc.angleZeroed') : t('f28.desc.noAngle'));
      break;
    case 'solar':
      parts.push(onOff(w.solar.lampOn));
      parts.push(w.solar.shutter ? t('f28.desc.shutterOpen') : t('f28.desc.shutterClosed'));
      parts.push(t(`f28.word.${w.solar.profile}`));
      break;
    case 'fiber':
      parts.push(w.solar.fiberSeated ? t('f28.desc.seated') : t('f28.desc.aside'));
      break;
    case 'bulb':
    case 'panel':
      parts.push(w.rail.source === o.kind ? t('f28.desc.mounted') : t('f28.desc.aside'));
      break;
    case 'supply':
      parts.push(onOff(w.rail.supplyOn));
      break;
    case 'luxhead':
      parts.push(w.lux.capOn ? t('f28.desc.capOn') : t('f28.desc.capOff'));
      if (Math.abs(w.rail.headDeg) >= 3) parts.push(t('f28.desc.tilted'));
      break;
    case 'luxmeter':
      parts.push(onOff(w.lux.power));
      parts.push(t(`f28.word.${w.lux.mode}`));
      parts.push(w.lux.zeroed ? t('f28.desc.zeroed') : t('f28.desc.notZeroed'));
      break;
    case 'cap':
      parts.push(w.lux.capOn ? t('f28.desc.capOn') : t('f28.desc.capOff'));
      break;
    case 'polarizer': {
      const q = w.pols[id as 'pol1' | 'pol2'];
      parts.push(q.seat ? t('f28.desc.onRail') : t('f28.desc.inTray'));
      if (q.damaged) parts.push(t('f28.desc.scratched'));
      break;
    }
    case 'filter':
      parts.push(w.filter.seat ? t('f28.desc.onRail') : t('f28.desc.inTray'));
      parts.push(t(`f28.word.${w.filter.color}`));
      break;
    case 'lights':
      parts.push(onOff(w.rail.roomLights));
      break;
  }
  return parts.join(' · ');
}
