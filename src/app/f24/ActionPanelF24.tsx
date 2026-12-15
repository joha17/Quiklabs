import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF24 } from './store';
import { describeObjectF24 } from './describe';
import { HoldButton } from './ui';
import type { F24Command } from '../../simulation/f24-world/commands';
import type { TurnsN } from '../../simulation/f24-world/types';
import { recordingF24, spinningF24, stoppedF24 } from '../../simulation/f24-world/world';
import { eyeTargetFor } from './LensF24';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F24: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (la manivela de a 0,05 rev/s, el freno de a 5 %, el selector de carga de a un paso);
 * no es un atajo científico: no hay «medir la fem» ni «calcular la eficiencia».
 */
export function ActionPanelF24() {
  const { t } = useTranslation();
  useF24((s) => s.version);
  const rt = useF24((s) => s.runtime);
  const stage = useF24((s) => s.stage);
  const sel = useF24((s) => s.selected);
  const held = useF24((s) => s.held);
  const dispatch = useF24((s) => s.dispatch);
  const toast = useF24((s) => s.toast);
  const demo = useF24((s) => !!s.demo);
  const setSettings = useF24((s) => s.setSettings);
  const nudge = useRef<number | null>(null);
  if (!rt) return null;
  const w = rt.world;
  const ctl = stage?.controller;
  const id = held ?? sel;
  const o = id ? w.objects[id] : undefined;

  const startNudge = (fn: () => void, ms = 120) => {
    if (nudge.current) window.clearInterval(nudge.current);
    fn();
    nudge.current = window.setInterval(fn, ms);
  };
  const stopNudge = () => {
    if (nudge.current) window.clearInterval(nudge.current);
    nudge.current = null;
  };
  const run = (r: { ok: boolean; code?: string } | undefined | void) => {
    if (r && !r.ok && r.code) {
      const k = `f24.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f24.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F24Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f24.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const get = () => useF24.getState().runtime!.world;
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F24Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
  const crankTo = (rps: number) => (ctl ? ctl.crankTo(rps) : (() => {
    if (!get().hand.grip) D({ type: 'gripCrank', on: true });
    return D({ type: 'turnCrank', rps: Math.round(rps * 20) / 20 });
  })());
  const lastRun = () => {
    const g = get();
    return g.runOrder[g.runOrder.length - 1];
  };
  const runRead = (key: string, type: 'readPeak' | 'readFreq' | 'readCurrent' | 'readTorque' | 'readPowerIn' | 'readPowerOut') =>
    btn(key, `🔍 ${t(`f24.act.${type}`)}`, () => (ctl ? ctl.readRun(type) : D({ type, run: lastRun() })), 'btn primary');
  const recording = !!recordingF24(w);

  if (id && o) {
    const c = w.circuit;
    switch (o.kind) {
      case 'crank': {
        btn('grip', t(w.hand.grip ? 'f24.act.release' : 'f24.act.grip'), () => (ctl ? ctl.toggleGrip() : D({ type: 'gripCrank', on: !w.hand.grip })), w.hand.grip ? 'btn ghost' : 'btn primary');
        hold('up', `▲ ${t('f24.act.faster', { rps: fmt(w.hand.rps, 2) })}`, () => void crankTo(get().hand.rps + 0.05), 200);
        hold('down', `▼ ${t('f24.act.slower')}`, () => void crankTo(get().hand.rps - 0.05), 200);
        for (const r of [0.5, 1, 1.5]) btn(`r${r}`, t('f24.act.rps', { rps: fmt(r, 1) }), () => crankTo(r));
        if (w.hand.rps !== 0) btn('stop', `■ ${t('f24.act.stopTurning')}`, () => crankTo(0), 'btn ghost');
        break;
      }
      case 'guard':
        toggle('open', !w.guard.closed, 'f24.act.closeGuard', 'f24.act.openGuard', { type: 'setGuard', closed: !w.guard.closed });
        if (w.guard.closed) toggle('latch', w.guard.latched, 'f24.act.latch', 'f24.act.unlatch', { type: 'latchGuard', on: !w.guard.latched });
        break;
      case 'pin':
        toggle('pin', w.pinIn, 'f24.act.pinIn', 'f24.act.pinOut', { type: 'setPin', on: !w.pinIn });
        break;
      case 'brake':
        hold('bUp', `▲ ${t('f24.act.brakeMore', { pct: Math.round(w.brake * 100) })}`, () => void D({ type: 'setBrake', level: Math.min(1, get().brake + 0.05) }), 200);
        hold('bDown', `▼ ${t('f24.act.brakeLess')}`, () => void D({ type: 'setBrake', level: Math.max(0, get().brake - 0.05) }), 200);
        if (w.brake > 0) btn('bOff', t('f24.act.brakeOff'), () => D({ type: 'setBrake', level: 0 }), 'btn ghost');
        break;
      case 'brushes':
        toggle('br', c.brushes === 'down', 'f24.act.brushesDown', 'f24.act.brushesUp', { type: 'setBrushes', down: c.brushes !== 'down' });
        if (c.tripped) btn('reset', t('f24.act.resetBreaker'), () => D({ type: 'resetBreaker' }), 'btn primary');
        break;
      case 'magnets':
        btn('gap', t(w.magnets.gapWide ? 'f24.act.gapNarrow' : 'f24.act.gapWide'), () => D({ type: 'setGap', wide: !w.magnets.gapWide }));
        btn('flip', t('f24.act.flipMagnets'), () => D({ type: 'flipMagnets' }), 'btn ghost');
        break;
      case 'rotor':
        for (const n of [50, 100, 200] as TurnsN[]) {
          if (n !== w.rotor.n) btn(`sw${n}`, t('f24.act.swap', { n }), () => (ctl ? ctl.mountCartridge(n) : D({ type: 'swapRotor', n })));
        }
        break;
      case 'cartridge': {
        const n = Number(id.slice(4)) as TurnsN;
        if (n !== w.rotor.n) btn('mount', t('f24.act.swap', { n }), () => (ctl ? ctl.mountCartridge(n) : D({ type: 'swapRotor', n })), 'btn primary');
        if (n !== w.rotor.n) {
          btn('drop', t('f24.act.dropCart'), () => D({ type: 'dropObject', id, heightCm: 20, speedCmS: 0 }), 'btn ghost');
          btn('bump', t('f24.act.bumpCart'), () => D({ type: 'dropObject', id, heightCm: 1, speedCmS: 200 }), 'btn ghost');
          const other = ([50, 100, 200] as TurnsN[]).find((x) => x !== n && x !== w.rotor.n);
          if (other) btn('seat', t('f24.act.seatOn', { n: other }), () => D({ type: 'dropObject', id, heightCm: 0, speedCmS: 0, seat: other }), 'btn ghost');
        }
        break;
      }
      case 'terminals':
        toggle('wire', c.loadWired, 'f24.act.wireLoad', 'f24.act.unwireLoad', { type: 'wireLoad', on: !c.loadWired });
        toggle('leads', w.voltmeter.leads, 'f24.act.leadsOn', 'f24.act.leadsOff', { type: 'voltmeterLeads', on: !w.voltmeter.leads });
        break;
      case 'probe':
        toggle('clamp', w.probe.clamped, 'f24.act.clampProbe', 'f24.act.unclampProbe', { type: 'clampProbe', on: !w.probe.clamped });
        btn('flip', t('f24.act.flipProbe'), () => D({ type: 'flipProbe' }), 'btn ghost');
        break;
      case 'load': {
        const loads = w.params.loads;
        const nx = (c.loadIdx + 1) % loads.length;
        btn('sel', t('f24.act.loadNext', { r: loads[nx] === null ? t('f24.act.openLabel') : `${String(loads[nx]).replace('.', ',')} Ω` }), () => D({ type: 'setLoad', idx: nx }));
        toggle('sw', c.loadOn, 'f24.act.loadOn', 'f24.act.loadOff', { type: 'loadSwitch', on: !c.loadOn });
        toggle('clampL', c.clamped, 'f24.act.clampLoad', 'f24.act.unclampLoad', { type: 'clampLoad', on: !c.clamped });
        break;
      }
      case 'voltmeter': {
        const vm = w.voltmeter;
        toggle('pw', vm.on, 'f24.act.powerOn', 'f24.act.powerOff', { type: 'voltmeterPower', on: !vm.on });
        btn('mode', t('f24.act.vmMode', { mode: vm.mode === 'AC' ? 'CC' : 'CA' }), () => D({ type: 'voltmeterMode', mode: vm.mode === 'AC' ? 'DC' : 'AC' }), 'btn ghost');
        const ranges = w.params.voltmeter.ranges;
        const nr = (vm.rangeIdx + 1) % ranges.length;
        btn('range', t('f24.act.range', { v: String(ranges[nr]).replace('.', ',') }), () => D({ type: 'voltmeterRange', idx: nr }), 'btn ghost');
        btn('read', `🔍 ${t('f24.act.readVoltmeter')}`, () => (ctl ? ctl.readVoltmeter() : D({ type: 'readVoltmeter' })), 'btn primary');
        eye('vm01');
        break;
      }
      case 'tacho':
        toggle('pw', w.tacho.on, 'f24.act.powerOn', 'f24.act.powerOff', { type: 'tachoPower', on: !w.tacho.on });
        btn('read', `🔍 ${t('f24.act.readTacho')}`, () => (ctl ? ctl.readTacho() : D({ type: 'readTacho' })), 'btn primary');
        eye('tacho01');
        break;
      case 'torque':
        btn('zero', t('f24.act.zeroTorque'), () => D({ type: 'zeroTorque' }), stoppedF24(w) && !w.hand.grip ? 'btn primary' : 'btn ghost');
        if (w.runOrder.length && !recording) runRead('tq', 'readTorque');
        eye('torque01');
        break;
      case 'scope': {
        const S = w.scope;
        toggle('pw', S.on, 'f24.act.powerOn', 'f24.act.powerOff', { type: 'scopePower', on: !S.on });
        btn('cap', t(recording ? 'f24.act.capturing' : 'f24.act.capture'), () => (ctl ? ctl.capture() : D({ type: 'capture' })), 'btn primary');
        const rates = w.params.scope.rates;
        const nRate = rates[(rates.indexOf(S.rateHz) + 1) % rates.length];
        btn('rate', t('f24.act.rate', { hz: nRate }), () => D({ type: 'setRate', hz: nRate }), 'btn ghost');
        const vr = w.params.scope.vRanges;
        const nv = (S.vRangeIdx + 1) % vr.length;
        btn('vr', t('f24.act.vRange', { v: String(vr[nv]).replace('.', ',') }), () => D({ type: 'setVRange', idx: nv }), 'btn ghost');
        const ns: TurnsN[] = [50, 100, 200];
        const nn = ns[(ns.indexOf(S.rotorN) + 1) % ns.length];
        btn('rn', t('f24.act.rotorSetting', { n: nn }), () => D({ type: 'setRotorSetting', n: nn }), 'btn ghost');
        if (w.runOrder.length && !recording) {
          runRead('pk', 'readPeak');
          runRead('fq', 'readFreq');
          runRead('cu', 'readCurrent');
          runRead('pi', 'readPowerIn');
          runRead('po', 'readPowerOut');
        }
        lens('scope01', t('f24.act.screen'));
        eye('scope01');
        break;
      }
    }
    btn('insp', `🔍 ${t('f24.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f24.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f24.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (spinningF24(w) && w.hand.rps !== 0 && o?.kind !== 'crank') btn('stopAll', `■ ${t('f24.act.stopTurning')}`, () => crankTo(0), 'btn ghost');

  const desc = id ? describeObjectF24(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f24.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f24.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
