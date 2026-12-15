/**
 * Nombres y descripciones accesibles de F21: estado de cada aparato en palabras (tablero nivelado o no, brújula e imán
 * sobre el tablero o guardados, sondas conectadas, con funda y cero, teslámetro encendido y rango, bornes y polaridad,
 * fuente encendida, vueltas enrolladas). Nunca revela la lectura que el estudiante debe tomar del instrumento (ni
 * campos, ni ángulos, ni corrientes, ni temperaturas).
 */
import type { F21World } from '../../simulation/f21-world/types';
import { t } from '../i18n';

export function f21NameOf(w: F21World, id: string): string {
  const k = `f21.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f21.kind.${o.kind}`) : id;
}

export const f21NameTag = (w: F21World, id: string) => f21NameOf(w, id);

export function describeObjectF21(w: F21World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f21NameOf(w, id)];
  const on = (b: boolean) => (b ? t('f21.desc.connected') : t('f21.desc.unplugged'));
  switch (o.kind) {
    case 'compass':
      parts.push(w.compass.onGrid ? t('f21.desc.onGrid', { x: w.compass.gx, y: w.compass.gy }) : t('f21.desc.home'));
      break;
    case 'magnet':
      parts.push(w.magnet.onGrid ? t('f21.desc.magnetOn', { x: w.magnet.gx, y: w.magnet.gy, deg: w.magnet.deg }) : t('f21.desc.inTray'));
      break;
    case 'grid':
      parts.push(w.gridLevel ? t('f21.desc.level') : t('f21.desc.notLevel'));
      break;
    case 'probe': {
      const pid = id === 'probe2' ? 'p2' : 'p1';
      const pr = w.probes[pid];
      parts.push(on(pr.connected));
      parts.push(pr.comp[w.tesla.rangeIdx] !== null ? t('f21.desc.zeroed') : t('f21.desc.notZeroed'));
      if (pr.sleeve) parts.push(t('f21.desc.sleeve'));
      parts.push(t('f21.desc.axis', { yaw: pr.yawDeg, pitch: pr.pitchDeg }));
      parts.push(pid === 'p1' ? t('f21.desc.carriage', { x: w.carriage.gx, y: w.carriage.gy }) : t('f21.desc.onAxis', { s: w.probe2S }));
      break;
    }
    case 'teslameter':
      parts.push(w.tesla.on ? t('f21.desc.on') : t('f21.desc.off'));
      parts.push(t('f21.desc.range', { ut: w.params.tesla.ranges[w.tesla.rangeIdx] }));
      break;
    case 'dip':
      parts.push(t('f21.desc.dipAz', { deg: w.dip.betaDeg }));
      parts.push(t(`f21.site.${w.params.site}`));
      break;
    case 'frame':
      parts.push(t('f21.desc.sides', { n: w.coil.sides }));
      parts.push(t('f21.desc.leads', { a: w.coil.leadA ? '✓' : '✗', b: w.coil.leadB ? '✓' : '✗' }));
      break;
    case 'reverser':
      parts.push(t(`f21.desc.pol${w.coil.polarity > 0 ? 'Pos' : w.coil.polarity < 0 ? 'Neg' : 'Off'}`));
      break;
    case 'supply':
      parts.push(w.supply.on ? t('f21.desc.on') : t('f21.desc.off'));
      parts.push(t('f21.desc.limits', { a: w.supply.iSet.toFixed(2).replace('.', ','), v: w.supply.vSet.toFixed(1).replace('.', ',') }));
      break;
    case 'iron':
      parts.push(t('f21.desc.ironAt', { x: Math.round(w.iron.x), y: Math.round(w.iron.y) }));
      break;
  }
  return parts.join(' · ');
}
