/**
 * Nombres y descripciones accesibles de F14: estado de cada aparato en palabras (base asegurada o suelta, carro en la
 * guía, resorte y émbolo acoplados, articulación invertida, motor acoplado y encendido, embrague, topes, cubierta,
 * cámara conectada con o sin cero y calibración, tarjeta, sensores conectados, registrador grabando). Nunca revela la
 * lectura que el estudiante debe tomar del instrumento (ni posiciones, ni fuerzas, ni el valor del dial).
 */
import type { F14World } from '../../simulation/f14-world/types';
import { drivingF14, gliderMovingF14 } from '../../simulation/f14-world/world';
import { t } from '../i18n';

export function f14NameOf(w: F14World, id: string): string {
  const k = `f14.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f14.kind.${o.kind}`) : id;
}

export const f14NameTag = (w: F14World, id: string) => f14NameOf(w, id);

export function describeObjectF14(w: F14World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f14NameOf(w, id)];
  const g = w.glider;
  const c = w.camera;
  const on = (b: boolean) => (b ? t('f14.desc.connected') : t('f14.desc.unplugged'));
  switch (o.kind) {
    case 'base':
      parts.push(w.baseSecured ? t('f14.desc.secured') : t('f14.desc.loose'));
      break;
    case 'rail':
      parts.push(g.onRail && !g.crashed ? t('f14.desc.gliderOn') : t('f14.desc.gliderOff'));
      break;
    case 'glider':
      if (g.crashed) parts.push(t('f14.desc.fallen'));
      else parts.push(g.held ? t('f14.desc.held') : gliderMovingF14(w) ? t('f14.desc.moving') : t('f14.desc.still'));
      break;
    case 'spring':
      parts.push(w.springAttached ? t('f14.desc.attached') : t('f14.desc.detached'));
      break;
    case 'damper':
      parts.push(w.damper.attached ? t('f14.desc.attached') : t('f14.desc.detached'));
      if (w.damper.attached && w.damper.inverted) parts.push(t('f14.desc.inverted'));
      break;
    case 'motor':
      parts.push(w.driver.on ? t('f14.desc.motorOn') : t('f14.desc.motorOff'));
      parts.push(w.driver.clutch ? t('f14.desc.clutchOn') : t('f14.desc.clutchOff'));
      if (drivingF14(w)) parts.push(t('f14.desc.driving'));
      break;
    case 'eccentric':
      parts.push(w.driver.coupled ? t('f14.desc.coupled') : t('f14.desc.uncoupled'));
      break;
    case 'stops':
      parts.push(w.stops.mounted ? t('f14.desc.mounted') : t('f14.desc.stowed'));
      if (w.stops.loose) parts.push(t('f14.desc.stopsLoose'));
      break;
    case 'cover':
      parts.push(w.coverClosed ? t('f14.desc.closed') : t('f14.desc.open'));
      break;
    case 'camera':
      parts.push(on(c.connected));
      parts.push(c.zeroed ? t('f14.desc.zeroed') : t('f14.desc.notZeroed'));
      parts.push(c.calibrated ? t('f14.desc.calibrated') : t('f14.desc.uncalibrated'));
      if (Math.abs(c.tiltDeg) >= 0.5) parts.push(t('f14.desc.tilted'));
      break;
    case 'card':
      parts.push(c.card ? t('f14.desc.cardIn') : t('f14.desc.cardOut'));
      break;
    case 'accel':
      parts.push(on(w.accelConnected));
      break;
    case 'force':
      parts.push(on(w.force.connected));
      parts.push(w.force.zeroed ? t('f14.desc.zeroed') : t('f14.desc.notZeroed'));
      break;
    case 'logger':
      parts.push(t('f14.desc.rate', { hz: c.rateHz }));
      parts.push(t('f14.desc.range', { cm: Math.round(w.params.camera.ranges[c.rangeIdx] * 100) }));
      parts.push(w.recording !== null ? t('f14.desc.recording') : t('f14.desc.runs', { n: w.runOrder.length }));
      break;
  }
  return parts.join(' · ');
}
