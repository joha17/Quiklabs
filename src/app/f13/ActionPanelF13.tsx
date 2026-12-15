import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF13 } from './store';
import { describeObjectF13 } from './describe';
import { HoldButton } from './ui';
import type { F13Command } from '../../simulation/f13-world/commands';
import type { GuardPos, RefPos } from '../../simulation/f13-world/types';
import { recordingF13, springMovingF13, swingingF13, xEqF13 } from '../../simulation/f13-world/world';
import { eyeTargetFor } from './LensF13';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F13: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (bajar la masa de a 0,5 cm y soltarla quieta, separar el balín de a 1°, el gato, la
 * fotopuerta y el hilo de a 0,5 cm); no es un atajo científico: no hay «medir k» ni «calcular g».
 */
export function ActionPanelF13() {
  const { t } = useTranslation();
  useF13((s) => s.version);
  const rt = useF13((s) => s.runtime);
  const stage = useF13((s) => s.stage);
  const sel = useF13((s) => s.selected);
  const held = useF13((s) => s.held);
  const dispatch = useF13((s) => s.dispatch);
  const toast = useF13((s) => s.toast);
  const demo = useF13((s) => !!s.demo);
  const setSettings = useF13((s) => s.setSettings);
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
      const k = `f13.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f13.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F13Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f13.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const busy = springMovingF13(w) || swingingF13(w) || !!recordingF13(w);
  const get = () => useF13.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F13Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const pullBy = (d: number) => {
    const g = get();
    const cur = g.spring.held ? (g.spring.x - xEqF13(g)) * 100 : 0;
    return D({ type: 'pullMass', dzCm: Math.round((cur + d) * 10) / 10 });
  };
  const swingBy = (d: number) => {
    const g = get();
    return D({ type: 'pullBob', angleDeg: Math.round((g.pendulum.theta * 180) / Math.PI + d), lateralDeg: 0 });
  };
  const nextRef: Record<RefPos, RefPos> = { aside: 'near', near: 'far', far: 'aside' };

  if (id && o) {
    const sp = w.spring;
    const pe = w.pendulum;
    switch (o.kind) {
      case 'stand':
        btn('secure', t(w.secured.spring ? 'f13.act.release' : 'f13.act.secure'), () => D({ type: 'secureBase', stand: 'spring', on: !w.secured.spring }), w.secured.spring ? 'btn ghost' : 'btn primary');
        if (sp.onHook) btn('latch', t(sp.latched ? 'f13.act.unlatch' : 'f13.act.latch'), () => D({ type: 'latchHook', on: !sp.latched }), sp.latched ? 'btn ghost' : 'btn primary');
        break;
      case 'spring':
        btn('hang', t(sp.onHook ? 'f13.act.unhang' : 'f13.act.hang'), () => D({ type: 'hangSpring', on: !sp.onHook }), sp.onHook ? 'btn ghost' : 'btn primary');
        if (sp.onHook) btn('latch', t(sp.latched ? 'f13.act.unlatch' : 'f13.act.latch'), () => D({ type: 'latchHook', on: !sp.latched }), sp.latched ? 'btn ghost' : 'btn primary');
        break;
      case 'hanger':
        btn('attach', t(sp.hanger ? 'f13.act.detach' : 'f13.act.attach'), () => D({ type: 'attachHanger', on: !sp.hanger }), sp.hanger ? 'btn ghost' : 'btn primary');
        if (sp.hanger) {
          btn('addDisk', t('f13.act.addDisk', { n: sp.disks }), () => D({ type: 'addDisk', offsetCm: 0 }));
          if (sp.disks > 0) btn('removeDisk', t('f13.act.removeDisk'), () => D({ type: 'removeDisk' }), 'btn ghost');
          if (Math.abs(sp.offsetCm) > 0) btn('center', t('f13.act.center'), () => D({ type: 'centerLoad' }), 'btn primary');
          hold('pullDown', `▼ ${t('f13.act.pullDown', { cm: fmt(sp.held ? (sp.x - xEqF13(w)) * 100 : 0, 1) })}`, () => void pullBy(0.5), 160);
          if (sp.held) hold('pullUp', `▲ ${t('f13.act.pullUp')}`, () => void pullBy(-0.5), 160);
          if (sp.held) btn('releaseM', t('f13.act.releaseMass'), () => D({ type: 'releaseMass', vCmS: 0 }), 'btn primary');
          if (springMovingF13(w)) btn('stopM', t('f13.act.stopMass'), () => D({ type: 'stopMass' }), 'btn ghost');
        }
        break;
      case 'rack':
      case 'vane':
        btn('vane', t(sp.vane ? 'f13.act.vaneOff' : 'f13.act.vaneOn'), () => D({ type: 'fitVane', on: !sp.vane }));
        if (sp.hanger) btn('addDisk', t('f13.act.addDisk', { n: sp.disks }), () => D({ type: 'addDisk', offsetCm: 0 }));
        break;
      case 'jack':
        hold('jUp', `▲ ${t('f13.act.jackUp', { cm: fmt(w.sensor.jackCm, 1) })}`, () => void (ctl ? ctl.jackTo(get().sensor.jackCm + 0.5) : D({ type: 'setJack', cm: get().sensor.jackCm + 0.5 })), 160);
        hold('jDown', `▼ ${t('f13.act.jackDown')}`, () => void (ctl ? ctl.jackTo(get().sensor.jackCm - 0.5) : D({ type: 'setJack', cm: get().sensor.jackCm - 0.5 })), 160);
        break;
      case 'sensor': {
        btn('conn', t(w.sensor.connected ? 'f13.act.unplug' : 'f13.act.plug'), () => D({ type: 'connectSensor', on: !w.sensor.connected }), w.sensor.connected ? 'btn ghost' : 'btn primary');
        hold('tiltL', `↶ ${t('f13.act.tilt', { deg: fmt(w.sensor.tiltDeg, 1) })}`, () => void D({ type: 'tiltSensor', deg: get().sensor.tiltDeg - 0.5 }), 200);
        hold('tiltR', `↷ ${t('f13.act.tiltR')}`, () => void D({ type: 'tiltSensor', deg: get().sensor.tiltDeg + 0.5 }), 200);
        break;
      }
      case 'guard': {
        const pos: GuardPos[] = ['ring', 'off', 'beam'];
        for (const g of pos) if (g !== w.sensor.guard) btn(`guard${g}`, t(`f13.act.guard.${g}`), () => D({ type: 'setGuard', pos: g }), g === 'ring' ? 'btn primary' : 'btn ghost');
        break;
      }
      case 'reference':
        btn('ref', t(`f13.act.ref.${nextRef[w.reference]}`), () => D({ type: 'placeReference', pos: nextRef[w.reference] }));
        break;
      case 'logger': {
        const rates = w.params.rates;
        const next = rates[(rates.indexOf(w.sensor.rateHz) + 1) % rates.length];
        btn('rec', t(recordingF13(w) ? 'f13.act.stopRec' : 'f13.act.startRec'), () => D({ type: recordingF13(w) ? 'stopRecording' : 'startRecording' }), 'btn primary');
        btn('rate', t('f13.act.rate', { hz: next }), () => D({ type: 'setRate', hz: next }));
        const nr = (w.sensor.rangeIdx + 1) % w.params.sensor.ranges.length;
        btn('range', t('f13.act.range', { n: w.params.sensor.ranges[nr] }), () => D({ type: 'setRange', idx: nr }));
        btn('zero', t('f13.act.zero'), () => D({ type: 'zeroSensor' }));
        btn('cal', t('f13.act.calibrate'), () => D({ type: 'calibrateSensor' }));
        btn('gate', t(w.gate.connected ? 'f13.act.gateOff' : 'f13.act.gateOn'), () => D({ type: 'connectGate', on: !w.gate.connected }), 'btn ghost');
        read('eq', t('f13.act.readEq'), ctl ? () => ctl.readEquilibrium() : undefined, { type: 'readEquilibrium' });
        lens('logger01', t('f13.act.screen'));
        break;
      }
      case 'balance':
        btn('tare', t('f13.act.tare'), () => D({ type: 'tareBalance' }));
        if (!w.balance.item && !sp.hanger) btn('putH', t('f13.act.putHanger'), () => D({ type: 'placeOnBalance', item: 'hanger' }));
        if (!w.balance.item && sp.disks === 0) btn('putD', t('f13.act.putDisks'), () => D({ type: 'placeOnBalance', item: 'disks' }));
        if (w.balance.item) btn('clear', t('f13.act.clearPan'), () => D({ type: 'placeOnBalance', item: null }), 'btn ghost');
        read('bal', t('f13.act.readBalance'), ctl ? () => ctl.readBalance() : undefined, { type: 'readBalance' });
        eye('balance01');
        break;
      case 'pstand':
        btn('secureP', t(w.secured.pendulum ? 'f13.act.release' : 'f13.act.secure'), () => D({ type: 'secureBase', stand: 'pendulum', on: !w.secured.pendulum }), w.secured.pendulum ? 'btn ghost' : 'btn primary');
        break;
      case 'pivot':
        hold('lUp', `▲ ${t('f13.act.shorter', { cm: fmt(pe.L * 100, 1) })}`, () => void D({ type: 'setLength', cm: get().pendulum.L * 100 - 0.5 }), 160);
        hold('lDown', `▼ ${t('f13.act.longer')}`, () => void D({ type: 'setLength', cm: get().pendulum.L * 100 + 0.5 }), 160);
        break;
      case 'bob':
        hold('swR', `→ ${t('f13.act.swing', { deg: fmt((pe.theta * 180) / Math.PI, 0) })}`, () => void swingBy(1), 160);
        hold('swL', `← ${t('f13.act.swingBack')}`, () => void swingBy(-1), 160);
        if (pe.held) btn('releaseB', t('f13.act.releaseBob'), () => D({ type: 'releaseBob', vDegS: 0 }), 'btn primary');
        if (swingingF13(w)) btn('stopB', t('f13.act.stopBob'), () => D({ type: 'stopBob' }), 'btn ghost');
        break;
      case 'protractor':
        read('angle', t('f13.act.readAngle'), ctl ? () => ctl.readAngle() : undefined, { type: 'readAngle', viewDeg: 0 });
        eye('protractor01');
        break;
      case 'scale':
        read('top', t('f13.act.readTop'), ctl ? () => ctl.readScale('top') : undefined, { type: 'readScale', target: 'top', viewDeg: 0 });
        read('bottom', t('f13.act.readBottom'), ctl ? () => ctl.readScale('bottom') : undefined, { type: 'readScale', target: 'bottom', viewDeg: 0 });
        eye('scale01');
        break;
      case 'gate':
        btn('gate', t(w.gate.connected ? 'f13.act.gateOff' : 'f13.act.gateOn'), () => D({ type: 'connectGate', on: !w.gate.connected }), w.gate.connected ? 'btn ghost' : 'btn primary');
        hold('gUp', `▲ ${t('f13.act.gateUp', { cm: fmt(w.gate.z, 1) })}`, () => void (ctl ? ctl.gateTo(get().gate.z + 0.5) : D({ type: 'setGateHeight', cm: get().gate.z + 0.5 })), 160);
        hold('gDown', `▼ ${t('f13.act.gateDown')}`, () => void (ctl ? ctl.gateTo(get().gate.z - 0.5) : D({ type: 'setGateHeight', cm: get().gate.z - 0.5 })), 160);
        read('period', t('f13.act.readPeriod'), ctl ? () => ctl.readGate() : undefined, { type: 'readGatePeriod' });
        break;
    }
    btn('insp', `🔍 ${t('f13.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f13.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f13.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (busy && springMovingF13(w) && o?.kind !== 'hanger') btn('stopAll', `■ ${t('f13.act.stopMass')}`, () => D({ type: 'stopMass' }), 'btn ghost');

  const desc = id ? describeObjectF13(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f13.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f13.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
