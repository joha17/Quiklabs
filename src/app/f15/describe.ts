/**
 * Nombres y descripciones accesibles de F15: estado de cada aparato en palabras (poste trabado o suelto, cuerda montada
 * o cortada, extremo fijo o libre, vibrador encendido, sensores conectados con o sin cero y calibración, bloque patrón,
 * tapa, calefactor, diapasones sonando, registrador grabando). Nunca revela la lectura que el estudiante debe tomar del
 * instrumento (ni tensiones, ni masas, ni tiempos, ni temperaturas).
 */
import type { F15World } from '../../simulation/f15-world/types';
import { forksRingingF15, forkAmpF15, stringMovingF15 } from '../../simulation/f15-world/world';
import { t } from '../i18n';

export function f15NameOf(w: F15World, id: string): string {
  const k = `f15.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f15.kind.${o.kind}`) : id;
}

export const f15NameTag = (w: F15World, id: string) => f15NameOf(w, id);

export function describeObjectF15(w: F15World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f15NameOf(w, id)];
  const s = w.string;
  const on = (b: boolean) => (b ? t('f15.desc.connected') : t('f15.desc.unplugged'));
  switch (o.kind) {
    case 'exciter':
      parts.push(w.exciter.on ? t('f15.desc.vibratorOn') : t('f15.desc.vibratorOff'));
      break;
    case 'string':
      if (s.snapped) parts.push(t('f15.desc.snapped'));
      else if (!s.mounted) parts.push(t('f15.desc.unmounted'));
      else {
        parts.push(t(`f15.desc.type${s.type}`));
        parts.push(stringMovingF15(w) ? t('f15.desc.moving') : t('f15.desc.still'));
      }
      break;
    case 'support':
      parts.push(w.support.secured ? t('f15.desc.secured') : t('f15.desc.loose'));
      parts.push(s.farEnd === 'fixed' ? t('f15.desc.fixedEnd') : t('f15.desc.freeEnd'));
      break;
    case 'dynamometer':
      parts.push(w.dyn.zeroed ? t('f15.desc.zeroed') : t('f15.desc.notZeroed'));
      break;
    case 'sensor': {
      const sn = w.sensors[id === 'sens2' ? 's2' : 's1'];
      parts.push(on(sn.connected));
      parts.push(sn.zeroed ? t('f15.desc.zeroed') : t('f15.desc.notZeroed'));
      parts.push(sn.calibrated ? t('f15.desc.calibrated') : t('f15.desc.uncalibrated'));
      if (Math.abs(sn.tiltDeg) >= 0.5) parts.push(t('f15.desc.tilted'));
      if (sn.knocked) parts.push(t('f15.desc.knocked'));
      break;
    }
    case 'gauge':
      parts.push(w.gaugeIn ? t('f15.desc.gaugeIn') : t('f15.desc.gaugeOut'));
      break;
    case 'balance':
      parts.push(w.balance.tared ? t('f15.desc.tared') : t('f15.desc.notZeroed'));
      parts.push(w.balance.sampleOn ? t('f15.desc.sampleOn') : t('f15.desc.empty'));
      break;
    case 'generator':
      parts.push(w.exciter.on ? t('f15.desc.vibratorOn') : t('f15.desc.vibratorOff'));
      break;
    case 'mic': {
      const m = id === 'mic02' ? w.mics.mic2 : w.mics.mic1;
      parts.push(on(m.connected));
      break;
    }
    case 'cap':
      parts.push(w.tube.capped ? t('f15.desc.capOn') : t('f15.desc.capOff'));
      break;
    case 'heater':
      parts.push(w.tube.heaterOn ? t('f15.desc.heaterOn') : t('f15.desc.heaterOff'));
      break;
    case 'thermometer':
      parts.push(on(w.thermo.connected));
      break;
    case 'fork': {
      const f = id === 'fork2' ? w.forks.fork2 : w.forks.fork1;
      parts.push(forkAmpF15(w, f) > 0.02 ? t('f15.desc.ringing') : t('f15.desc.silent'));
      if (id === 'fork2') parts.push(t('f15.desc.rider', { mm: w.forks.riderMm.toFixed(1).replace('.', ',') }));
      break;
    }
    case 'tube':
      parts.push(w.tube.capped ? t('f15.desc.capOn') : t('f15.desc.capOff'));
      break;
    case 'logger':
      parts.push(t(`f15.desc.input_${w.logger.input}`));
      parts.push(t('f15.desc.rate', { hz: w.logger.rateHz }));
      parts.push(w.logger.trigger ? t('f15.desc.armed') : t('f15.desc.manual'));
      parts.push(w.recording !== null ? t('f15.desc.recording') : t('f15.desc.runs', { n: w.runOrder.length }));
      if (forksRingingF15(w)) parts.push(t('f15.desc.ringing'));
      break;
  }
  return parts.join(' · ');
}
