/**
 * Nombres y descripciones accesibles de F17: estado de cada aparato en palabras (sensor trabado o suelto, conectado,
 * con o sin cero y calibración; esferas y fuentes cargadas o neutras; pantalla y pesa puestas; fuente encendida;
 * cables de los electrodos; punta apoyada). Nunca revela la lectura que el estudiante debe tomar del instrumento (ni
 * fuerzas, ni posiciones, ni potenciales, ni tensiones).
 */
import type { ChargeId, F17World } from '../../simulation/f17-world/types';
import { t } from '../i18n';

export function f17NameOf(w: F17World, id: string): string {
  const k = `f17.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f17.kind.${o.kind}`) : id;
}

export const f17NameTag = (w: F17World, id: string) => f17NameOf(w, id);

const CHARGE_OF: Record<string, ChargeId> = { sphereA: 'A', sphereB: 'B', c1: 'c1', c2: 'c2', c3: 'c3', probe01: 'probe' };

/** Estado de carga en palabras (signo, sin el valor). */
const chargeWord = (q: number) => (q > 0.5e-9 ? t('f17.desc.positive') : q < -0.5e-9 ? t('f17.desc.negative') : t('f17.desc.neutral'));

export function describeObjectF17(w: F17World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f17NameOf(w, id)];
  const on = (b: boolean) => (b ? t('f17.desc.connected') : t('f17.desc.unplugged'));
  if (CHARGE_OF[id]) parts.push(chargeWord(w.q[CHARGE_OF[id]]));
  switch (o.kind) {
    case 'forceSensor':
      parts.push(on(w.force.connected));
      parts.push(w.force.secured ? t('f17.desc.secured') : t('f17.desc.loose'));
      parts.push(w.force.zeroed ? t('f17.desc.zeroed') : t('f17.desc.notZeroed'));
      parts.push(w.force.calibrated ? t('f17.desc.calibrated') : t('f17.desc.uncalibrated'));
      if (Math.abs(w.force.tiltDeg) >= 0.5) parts.push(t('f17.desc.tilted'));
      if (w.force.knocked) parts.push(t('f17.desc.knocked'));
      break;
    case 'shield':
      parts.push(w.coulomb.shieldIn ? t('f17.desc.shieldIn') : t('f17.desc.aside'));
      break;
    case 'calMass':
      parts.push(w.coulomb.calIn ? t('f17.desc.hung') : t('f17.desc.aside'));
      break;
    case 'bead':
      parts.push(w.board.sources[id as 'c1' | 'c2' | 'c3'].on ? t('f17.desc.onBoard') : t('f17.desc.onRack'));
      break;
    case 'probeMeter':
      parts.push(on(w.probeSensor.connected));
      parts.push(w.probeSensor.zeroed ? t('f17.desc.zeroed') : t('f17.desc.notZeroed'));
      break;
    case 'electrometer':
      parts.push(w.electrometer.grounded ? t('f17.desc.grounded') : t('f17.desc.floating'));
      break;
    case 'electrode': {
      const lead = w.supply.wires[id as 'elecL' | 'elecR'];
      parts.push(lead === '+' ? t('f17.desc.leadPlus') : lead === '-' ? t('f17.desc.leadMinus') : t('f17.desc.leadNone'));
      if (w.meter.com === id) parts.push(t('f17.desc.com'));
      break;
    }
    case 'tip':
      parts.push(w.tip.pressed ? t('f17.desc.pressed') : t('f17.desc.lifted'));
      break;
    case 'supply':
      parts.push(w.supply.on ? t('f17.desc.on') : t('f17.desc.off'));
      break;
    case 'meter':
      parts.push(t(`f17.desc.mode${w.meter.mode}`));
      parts.push(w.meter.zeroed ? t('f17.desc.zeroed') : t('f17.desc.notZeroed'));
      break;
  }
  return parts.join(' · ');
}
