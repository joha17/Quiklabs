/**
 * Nombres y descripciones accesibles de F13: estado de cada aparato en palabras (bases aseguradas o sueltas, resorte
 * colgado con o sin pestillo, carga del portamasas, aleta, protección, placa de referencia, detector conectado con o
 * sin cero y escala, registrador grabando, balanza tarada, balín quieto u oscilando, fotopuerta alineada). Nunca revela
 * la lectura que el estudiante debe tomar del instrumento (ni distancias, ni tiempos, ni masas, ni longitudes).
 */
import type { F13World } from '../../simulation/f13-world/types';
import { gateAlignedF13, springMovingF13, swingingF13 } from '../../simulation/f13-world/world';
import { hangerAt } from '../../simulation/f13-world/geometry';
import { t } from '../i18n';

export function f13NameOf(w: F13World, id: string): string {
  const k = `f13.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f13.kind.${o.kind}`) : id;
}

export const f13NameTag = (w: F13World, id: string) => f13NameOf(w, id);

export function describeObjectF13(w: F13World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f13NameOf(w, id)];
  const s = w.spring;
  const sn = w.sensor;
  switch (o.kind) {
    case 'stand':
      parts.push(w.secured.spring ? t('f13.desc.secured') : t('f13.desc.loose'));
      break;
    case 'pstand':
      parts.push(w.secured.pendulum ? t('f13.desc.secured') : t('f13.desc.loose'));
      break;
    case 'spring':
      parts.push(s.onHook ? (s.latched ? t('f13.desc.hungLatched') : t('f13.desc.hungOpen')) : t('f13.desc.onBench'));
      break;
    case 'hanger': {
      const at = hangerAt(w);
      parts.push(s.fallen ? t('f13.desc.fallen') : t(`f13.desc.at.${at}`));
      if (at === 'spring') {
        parts.push(t('f13.desc.disks', { n: s.disks }));
        if (s.vane) parts.push(t('f13.desc.vaneOn'));
        if (Math.abs(s.offsetCm) >= 0.2) parts.push(t('f13.desc.offCenter'));
        parts.push(s.held ? t('f13.desc.held') : springMovingF13(w) ? t('f13.desc.moving') : t('f13.desc.still'));
      }
      break;
    }
    case 'rack': {
      const free = 4 - (hangerAt(w) === 'spring' ? s.disks : 0) - (w.balance.item === 'disks' ? 4 : 0);
      parts.push(t('f13.desc.disks', { n: Math.max(0, free) }));
      break;
    }
    case 'vane':
      parts.push(s.vane ? t('f13.desc.at.spring') : t('f13.desc.at.rack'));
      break;
    case 'jack':
      parts.push(sn.jackCm > 0.5 ? t('f13.desc.raised') : t('f13.desc.folded'));
      break;
    case 'sensor':
      parts.push(sn.connected ? t('f13.desc.connected') : t('f13.desc.unplugged'));
      parts.push(sn.zeroed ? t('f13.desc.zeroed') : t('f13.desc.notZeroed'));
      parts.push(sn.calibrated ? t('f13.desc.calibrated') : t('f13.desc.uncalibrated'));
      if (Math.abs(sn.tiltDeg) >= 0.5) parts.push(t('f13.desc.tilted'));
      if (sn.damaged) parts.push(t('f13.desc.damaged'));
      break;
    case 'guard':
      parts.push(t(`f13.desc.guard.${sn.guard}`));
      break;
    case 'reference':
      parts.push(t(`f13.desc.ref.${w.reference}`));
      break;
    case 'logger':
      parts.push(t('f13.desc.rate', { hz: sn.rateHz }));
      parts.push(t('f13.desc.range', { m: w.params.sensor.ranges[sn.rangeIdx] }));
      parts.push(w.recording !== null ? t('f13.desc.recording') : t('f13.desc.runs', { n: w.runOrder.length }));
      break;
    case 'balance':
      parts.push(w.balance.item ? t(`f13.desc.pan.${w.balance.item}`) : t('f13.desc.pan.empty'));
      parts.push(w.balance.tared ? t('f13.desc.tared') : t('f13.desc.notTared'));
      break;
    case 'bob':
      parts.push(w.pendulum.held ? t('f13.desc.held') : swingingF13(w) ? t('f13.desc.swinging') : t('f13.desc.still'));
      break;
    case 'gate':
      parts.push(w.gate.connected ? t('f13.desc.connected') : t('f13.desc.unplugged'));
      parts.push(gateAlignedF13(w) ? t('f13.desc.aligned') : t('f13.desc.notAligned'));
      break;
  }
  return parts.join(' · ');
}
