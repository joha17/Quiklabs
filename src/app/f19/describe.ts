/**
 * Nombres y descripciones accesibles de F19: estado de cada aparato en palabras (poste trabado o suelto, cuerda montada
 * o cortada, extremo fijo o libre, vibrador encendido, sensores conectados con o sin cero y calibración, bloque patrón,
 * tapa, calefactor, diapasones sonando, registrador grabando). Nunca revela la lectura que el estudiante debe tomar del
 * instrumento (ni tensiones, ni masas, ni tiempos, ni temperaturas).
 */
import type { F19World } from '../../simulation/f19-world/types';
import { forksRingingF19, forkAmpF19, stringMovingF19 } from '../../simulation/f19-world/world';
import { t } from '../i18n';

export function f19NameOf(w: F19World, id: string): string {
  const k = `f19.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f19.kind.${o.kind}`) : id;
}

export const f19NameTag = (w: F19World, id: string) => f19NameOf(w, id);

export function describeObjectF19(w: F19World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f19NameOf(w, id)];
  const s = w.string;
  const on = (b: boolean) => (b ? t('f19.desc.connected') : t('f19.desc.unplugged'));
  switch (o.kind) {
    case 'exciter':
      parts.push(w.exciter.on ? t('f19.desc.vibratorOn') : t('f19.desc.vibratorOff'));
      break;
    case 'string':
      if (s.snapped) parts.push(t('f19.desc.snapped'));
      else if (!s.mounted) parts.push(t('f19.desc.unmounted'));
      else {
        parts.push(t(`f19.desc.type${s.type}`));
        parts.push(stringMovingF19(w) ? t('f19.desc.moving') : t('f19.desc.still'));
      }
      break;
    case 'support':
      parts.push(w.support.secured ? t('f19.desc.secured') : t('f19.desc.loose'));
      parts.push(s.farEnd === 'fixed' ? t('f19.desc.fixedEnd') : t('f19.desc.freeEnd'));
      break;
    case 'dynamometer':
      parts.push(w.dyn.zeroed ? t('f19.desc.zeroed') : t('f19.desc.notZeroed'));
      break;
    case 'sensor': {
      const sn = w.sensors[id === 'sens2' ? 's2' : 's1'];
      parts.push(on(sn.connected));
      parts.push(sn.zeroed ? t('f19.desc.zeroed') : t('f19.desc.notZeroed'));
      parts.push(sn.calibrated ? t('f19.desc.calibrated') : t('f19.desc.uncalibrated'));
      if (Math.abs(sn.tiltDeg) >= 0.5) parts.push(t('f19.desc.tilted'));
      if (sn.knocked) parts.push(t('f19.desc.knocked'));
      break;
    }
    case 'gauge':
      parts.push(w.gaugeIn ? t('f19.desc.gaugeIn') : t('f19.desc.gaugeOut'));
      break;
    case 'balance':
      parts.push(w.balance.tared ? t('f19.desc.tared') : t('f19.desc.notZeroed'));
      parts.push(w.balance.sampleOn ? t('f19.desc.sampleOn') : t('f19.desc.empty'));
      break;
    case 'generator':
      parts.push(w.exciter.on ? t('f19.desc.vibratorOn') : t('f19.desc.vibratorOff'));
      break;
    case 'mic': {
      const m = id === 'mic02' ? w.mics.mic2 : w.mics.mic1;
      parts.push(on(m.connected));
      break;
    }
    case 'cap':
      parts.push(w.tube.capped ? t('f19.desc.capOn') : t('f19.desc.capOff'));
      break;
    case 'heater':
      parts.push(w.tube.heaterOn ? t('f19.desc.heaterOn') : t('f19.desc.heaterOff'));
      break;
    case 'thermometer':
      parts.push(on(w.thermo.connected));
      break;
    case 'fork': {
      const f = id === 'fork2' ? w.forks.fork2 : w.forks.fork1;
      parts.push(forkAmpF19(w, f) > 0.02 ? t('f19.desc.ringing') : t('f19.desc.silent'));
      if (id === 'fork2') parts.push(t('f19.desc.rider', { mm: w.forks.riderMm.toFixed(1).replace('.', ',') }));
      break;
    }
    case 'tube':
      parts.push(w.tube.capped ? t('f19.desc.capOn') : t('f19.desc.capOff'));
      break;
    case 'logger':
      parts.push(t(`f19.desc.input_${w.logger.input}`));
      parts.push(t('f19.desc.rate', { hz: w.logger.rateHz }));
      parts.push(w.logger.trigger ? t('f19.desc.armed') : t('f19.desc.manual'));
      parts.push(w.recording !== null ? t('f19.desc.recording') : t('f19.desc.runs', { n: w.runOrder.length }));
      if (forksRingingF19(w)) parts.push(t('f19.desc.ringing'));
      break;
  }
  return parts.join(' · ');
}
