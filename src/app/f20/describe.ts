/**
 * Nombres y descripciones accesibles de F20: estado de cada aparato en palabras (placa sujeta o suelta, pieza en la
 * bandeja o en qué agujeros, pata asentada o apoyada, fuente encendida o apagada y en límite, modo del multímetro y
 * dónde están sus puntas, sensor con o sin cero y calibración). Nunca revela la lectura que el estudiante debe tomar del
 * instrumento (ni tensiones, ni corrientes, ni resistencias).
 */
import type { F20World } from '../../simulation/f20-world/types';
import { leadStateF20 } from '../../simulation/f20-world/world';
import { t } from '../i18n';

export function f20NameOf(w: F20World, id: string): string {
  const k = `f20.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f20.kind.${o.kind}`) : id;
}

export const f20NameTag = (w: F20World, id: string) => f20NameOf(w, id);

/** «a5 → b9», con «apoyada» si una pata no está asentada. */
export function f20Where(w: F20World, id: string): string {
  const p = w.parts[id];
  if (!p) return '';
  if (!p.a.hole && !p.b.hole) return t('f20.desc.inTray');
  const end = (e: 'a' | 'b') => {
    const s = leadStateF20(w, id, e);
    return s === 'off' ? t('f20.desc.legOut') : s === 'loose' ? `${p[e].hole} (${t('f20.desc.loose')})` : String(p[e].hole);
  };
  return `${end('a')} → ${end('b')}`;
}

const probeText = (at: string | null) => (at === null ? t('f20.desc.holstered') : at.includes(':') ? t('f20.desc.clip', { id: at.split(':')[0].toUpperCase(), end: at.split(':')[1] }) : at);

export function describeObjectF20(w: F20World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f20NameOf(w, id)];
  const p = w.parts[id];
  switch (o.kind) {
    case 'board':
      parts.push(w.board.secured ? t('f20.desc.secured') : t('f20.desc.unsecured'));
      break;
    case 'supply': {
      const s = w.supply;
      parts.push(s.on && !s.tripped ? t('f20.desc.on') : t('f20.desc.off'));
      if (s.tripped) parts.push(t('f20.desc.tripped'));
      else if (s.on && s.cc) parts.push(t('f20.desc.cc'));
      parts.push(t('f20.desc.leads', { pos: s.pos ?? t('f20.desc.hung'), neg: s.neg ?? t('f20.desc.hung') }));
      break;
    }
    case 'meter': {
      const m = w.meter;
      parts.push(t(`f20.meterMode.${m.mode}`));
      parts.push(t('f20.desc.probes', { red: probeText(m.red), black: probeText(m.black) }));
      if (!m.fuseOk) parts.push(t('f20.desc.fuseBlown'));
      if (m.relDone) parts.push(t('f20.desc.rel'));
      break;
    }
    case 'sensor': {
      const sn = w.sensors[id === 'cs2' ? 'cs2' : 'cs1'];
      parts.push(f20Where(w, id));
      parts.push(sn.zeroed ? t('f20.desc.zeroed') : t('f20.desc.notZeroed'));
      parts.push(sn.calibrated ? t('f20.desc.calibrated') : t('f20.desc.uncalibrated'));
      parts.push(t('f20.desc.rate', { hz: sn.rateHz }));
      break;
    }
    case 'resistor':
    case 'jumper':
    case 'switch':
    case 'bulb':
      if (p) {
        parts.push(f20Where(w, id));
        if (p.burnt) parts.push(t('f20.desc.burnt'));
        else if (p.tempC > w.params.resistor.hotC) parts.push(t('f20.desc.hot'));
        if (p.kind === 'switch') parts.push(p.closed ? t('f20.desc.closed') : t('f20.desc.open'));
      }
      break;
  }
  return parts.join(' · ');
}
