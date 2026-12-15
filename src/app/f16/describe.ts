/**
 * Nombres y descripciones accesibles de F16: estado de cada aparato en palabras (plancha encendida o apagada, sondas
 * conectadas, con cero y pendiente y dónde están, bloques en el baño o en el vaso, vaso en la camisa o en el platillo,
 * tapa, barras trabadas, fuente acoplada, termopares prendidos, registrador grabando). Nunca revela la lectura que el
 * estudiante debe tomar del instrumento (ni masas, ni volúmenes, ni temperaturas, ni tiempos).
 */
import type { F16World, ProbeId, TcId } from '../../simulation/f16-world/types';
import { recordingF16 } from '../../simulation/f16-world/world';
import { t } from '../i18n';

export function f16NameOf(w: F16World, id: string): string {
  const k = `f16.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f16.kind.${o.kind}`) : id;
}

export const f16NameTag = (w: F16World, id: string) => f16NameOf(w, id);

export function describeObjectF16(w: F16World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f16NameOf(w, id)];
  const on = (b: boolean) => (b ? t('f16.desc.connected') : t('f16.desc.unplugged'));
  switch (o.kind) {
    case 'hotplate':
    case 'bath':
      parts.push(w.bath.on ? t('f16.desc.plateOn') : t('f16.desc.plateOff'));
      parts.push(t('f16.desc.setpoint', { c: w.bath.setpointC.toFixed(1).replace('.', ',') }));
      break;
    case 'probe': {
      const p = w.probes[id as ProbeId];
      parts.push(on(p.connected));
      parts.push(t(`f16.desc.probeAt.${p.place}`));
      parts.push(p.zeroed ? t('f16.desc.zeroed') : t('f16.desc.notZeroed'));
      parts.push(p.spanned ? t('f16.desc.spanned') : t('f16.desc.notSpanned'));
      parts.push(t(`f16.range.${p.range}`));
      break;
    }
    case 'block':
      parts.push(t(`f16.desc.blockAt.${w.blocks[id as 'blockAl' | 'blockCu'].place}`));
      break;
    case 'cup':
    case 'calorimeter':
    case 'lid':
    case 'stirrer':
      parts.push(t(w.cup.place === 'jacket' ? 'f16.desc.cupInJacket' : 'f16.desc.cupOnBalance'));
      parts.push(w.cup.lid ? t('f16.desc.lidOn') : t('f16.desc.lidOff'));
      parts.push(w.cup.water > 1e-6 ? t('f16.desc.withWater') : t('f16.desc.dry'));
      break;
    case 'balance':
      parts.push(w.balance.tared ? t('f16.desc.tared') : t('f16.desc.notZeroed'));
      break;
    case 'cylinder':
      parts.push(w.cylinder.ml > 0 ? t('f16.desc.withWater') : t('f16.desc.dry'));
      break;
    case 'bar': {
      const b = w.bars[id as 'barAl' | 'barCu'];
      parts.push(b.locked ? t('f16.desc.locked') : t('f16.desc.loose'));
      if (w.source.bar === id) parts.push(t('f16.desc.coupled'));
      break;
    }
    case 'source':
      parts.push(w.source.tripped ? t('f16.desc.tripped') : w.source.on ? t('f16.desc.sourceOn') : t('f16.desc.sourceOff'));
      parts.push(w.source.bar ? t('f16.desc.coupledTo', { bar: f16NameOf(w, w.source.bar) }) : t('f16.desc.parked'));
      break;
    case 'tc': {
      const c = w.tcs[id as TcId];
      parts.push(on(c.connected));
      parts.push(c.bar ? t('f16.desc.clippedTo', { bar: f16NameOf(w, c.bar) }) : t('f16.desc.parked'));
      if (Math.abs(c.tiltDeg) >= 0.5) parts.push(t('f16.desc.tilted'));
      break;
    }
    case 'logger':
      parts.push(t('f16.desc.interval', { s: w.logger.intervalS }));
      parts.push(w.evidence.__tcZero ? t('f16.desc.zeroed') : t('f16.desc.notZeroed'));
      parts.push(recordingF16(w) ? t('f16.desc.recording') : t('f16.desc.runs', { n: w.runOrder.length }));
      break;
  }
  return parts.join(' · ');
}
