/**
 * Nombres y descripciones accesibles de F24: estado de cada aparato en palabras (cárter abierto, cerrado o trabado,
 * pasador puesto, manivela tomada y a qué rapidez gira la mano, escobillas, entrehierro y polaridad, carga cableada y
 * sujeta, instrumentos encendidos). Nunca revela la lectura que el estudiante debe tomar del instrumento (ni tensiones,
 * ni rpm, ni pares).
 */
import type { F24World } from '../../simulation/f24-world/types';
import { spinningF24 } from '../../simulation/f24-world/world';
import { t } from '../i18n';

export function f24NameOf(w: F24World, id: string): string {
  const k = `f24.obj.${id}`;
  if (t(k) !== k) return t(k);
  const o = w.objects[id];
  return o ? t(`f24.kind.${o.kind}`) : id;
}

export const f24NameTag = (w: F24World, id: string) => f24NameOf(w, id);

const fmt = (v: number, d: number) => v.toFixed(d).replace('.', ',');

export function describeObjectF24(w: F24World, id: string): string {
  const o = w.objects[id];
  if (!o) return '';
  const parts: string[] = [f24NameOf(w, id)];
  const c = w.circuit;
  switch (o.kind) {
    case 'guard':
      parts.push(!w.guard.closed ? t('f24.desc.guardOpen') : w.guard.latched ? t('f24.desc.guardLatched') : t('f24.desc.guardClosed'));
      break;
    case 'pin':
      parts.push(w.pinIn ? t('f24.desc.pinIn') : t('f24.desc.pinOut'));
      break;
    case 'crank':
      parts.push(w.hand.grip ? t('f24.desc.gripped', { rps: fmt(w.hand.rps, 2) }) : t('f24.desc.released'));
      parts.push(spinningF24(w) ? t('f24.desc.spinning') : t('f24.desc.still'));
      break;
    case 'rotor':
      parts.push(t('f24.desc.turns', { n: w.rotor.n }));
      parts.push(spinningF24(w) ? t('f24.desc.spinning') : t('f24.desc.still'));
      break;
    case 'magnets':
      parts.push(w.magnets.gapWide ? t('f24.desc.gapWide') : t('f24.desc.gapNarrow'));
      parts.push(w.magnets.flipped ? t('f24.desc.polS') : t('f24.desc.polN'));
      break;
    case 'brushes':
      parts.push(c.brushes === 'down' ? t('f24.desc.brushesDown') : t('f24.desc.brushesUp'));
      if (c.tripped) parts.push(t('f24.desc.tripped'));
      break;
    case 'brake':
      parts.push(w.brake > 0 ? t('f24.desc.brakeOn', { pct: Math.round(w.brake * 100) }) : t('f24.desc.brakeOff'));
      break;
    case 'terminals':
      parts.push(c.loadWired ? t('f24.desc.wired') : t('f24.desc.unwired'));
      parts.push(w.voltmeter.leads ? t('f24.desc.leadsOn') : t('f24.desc.leadsOff'));
      break;
    case 'probe':
      parts.push(w.probe.clamped ? t('f24.desc.clamped') : t('f24.desc.unclamped'));
      parts.push(w.probe.dir === 1 ? t('f24.desc.dirFwd') : t('f24.desc.dirRev'));
      break;
    case 'load': {
      const R = w.params.loads[c.loadIdx] ?? null;
      parts.push(R === null ? t('f24.desc.loadOpen') : t('f24.desc.loadR', { ohm: String(R).replace('.', ',') }));
      parts.push(c.loadOn ? t('f24.desc.switchOn') : t('f24.desc.switchOff'));
      parts.push(c.clamped ? t('f24.desc.loadClamped') : t('f24.desc.loadLoose'));
      break;
    }
    case 'voltmeter':
      parts.push(w.voltmeter.on ? t('f24.desc.on') : t('f24.desc.off'));
      parts.push(t('f24.desc.vmMode', { mode: w.voltmeter.mode === 'AC' ? 'CA' : 'CC', v: String(w.params.voltmeter.ranges[w.voltmeter.rangeIdx]).replace('.', ',') }));
      break;
    case 'tacho':
      parts.push(w.tacho.on ? t('f24.desc.on') : t('f24.desc.off'));
      break;
    case 'torque':
      parts.push(w.torque.zeroed ? t('f24.desc.zeroed') : t('f24.desc.notZeroed'));
      break;
    case 'scope':
      parts.push(w.scope.on ? t('f24.desc.on') : t('f24.desc.off'));
      parts.push(t('f24.desc.scopeCfg', { hz: w.scope.rateHz, v: String(w.params.scope.vRanges[w.scope.vRangeIdx]).replace('.', ','), n: w.scope.rotorN }));
      break;
    case 'cartridge': {
      const n = Number(id.slice(4));
      parts.push(w.rotor.n === n ? t('f24.desc.mounted') : t('f24.desc.inRack'));
      if (w.damage[String(n)]) parts.push(t('f24.desc.damaged'));
      break;
    }
  }
  return parts.join(' · ');
}
