import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF14 } from './store';
import { describeObjectF14 } from './describe';
import { HoldButton } from './ui';
import type { F14Command } from '../../simulation/f14-world/commands';
import { drivingF14, gliderMovingF14, recordingF14 } from '../../simulation/f14-world/world';
import { eyeTargetFor } from './LensF14';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F14: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (separar el carro de a 0,5 cm y soltarlo quieto, el dial de a 0,1 kg/s, la frecuencia
 * de a 0,05 Hz y la amplitud de a 0,1 cm); no es un atajo científico: no hay «medir b» ni «buscar la resonancia».
 */
export function ActionPanelF14() {
  const { t } = useTranslation();
  useF14((s) => s.version);
  const rt = useF14((s) => s.runtime);
  const stage = useF14((s) => s.stage);
  const sel = useF14((s) => s.selected);
  const held = useF14((s) => s.held);
  const dispatch = useF14((s) => s.dispatch);
  const toast = useF14((s) => s.toast);
  const demo = useF14((s) => !!s.demo);
  const setSettings = useF14((s) => s.setSettings);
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
      const k = `f14.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f14.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F14Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f14.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const busy = gliderMovingF14(w) || drivingF14(w) || !!recordingF14(w);
  const get = () => useF14.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F14Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const pullBy = (d: number) => {
    const g = get();
    return D({ type: 'pullGlider', dxCm: Math.round((g.glider.x * 100 + d) * 10) / 10 });
  };
  const lastRun = () => {
    const g = get();
    return g.runOrder[g.runOrder.length - 1];
  };

  if (id && o) {
    const g = w.glider;
    const d = w.driver;
    const c = w.camera;
    const onRail = g.onRail && !g.crashed;
    const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F14Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
    switch (o.kind) {
      case 'base':
        toggle('secure', w.baseSecured, 'f14.act.secure', 'f14.act.release', { type: 'secureBase', on: !w.baseSecured });
        break;
      case 'rail':
      case 'glider':
        if (!onRail) btn('seat', t('f14.act.seat'), () => D({ type: 'seatGlider', on: true }), 'btn primary');
        if (onRail && w.springAttached) {
          hold('pullR', `→ ${t('f14.act.pullRight', { cm: fmt(g.x * 100, 1) })}`, () => void pullBy(0.5), 160);
          hold('pullL', `← ${t('f14.act.pullLeft')}`, () => void pullBy(-0.5), 160);
          if (g.held) btn('releaseG', t('f14.act.releaseGlider'), () => D({ type: 'releaseGlider', vCmS: 0 }), 'btn primary');
          if (gliderMovingF14(w) || g.held) btn('stopG', t('f14.act.stopGlider'), () => D({ type: 'stopGlider' }), 'btn ghost');
        }
        break;
      case 'spring':
        toggle('spring', w.springAttached, 'f14.act.attach', 'f14.act.detach', { type: 'attachSpring', on: !w.springAttached });
        break;
      case 'damper': {
        const p = w.params;
        if (!w.damper.attached) {
          btn('attachD', t('f14.act.attach'), () => D({ type: 'attachDamper', on: true }), 'btn primary');
          btn('attachInv', t('f14.act.attachInverted'), () => D({ type: 'attachDamper', on: true, inverted: true }), 'btn ghost');
        } else btn('detachD', t('f14.act.detach'), () => D({ type: 'attachDamper', on: false }), 'btn ghost');
        const setB = (v: number) => (ctl ? ctl.dampingTo(v) : D({ type: 'setDamping', b: Math.max(0, Math.min(p.dialMax, Math.round(v * 10) / 10)) }));
        hold('bUp', `▲ ${t('f14.act.dialUp', { b: fmt(w.damper.dial, 1) })}`, () => void setB(get().damper.dial + p.dialStep), 200);
        hold('bDown', `▼ ${t('f14.act.dialDown')}`, () => void setB(get().damper.dial - p.dialStep), 200);
        read('dial', t('f14.act.readDial'), ctl ? () => ctl.readDial() : undefined, { type: 'readDial', viewDeg: 0 });
        eye('damper01');
        break;
      }
      case 'motor':
      case 'eccentric': {
        toggle('couple', d.coupled, 'f14.act.couple', 'f14.act.uncouple', { type: 'coupleDriver', on: !d.coupled });
        const setF = (v: number) => (ctl ? ctl.frequencyTo(v) : D({ type: 'setFrequency', hz: Math.round(v * 20) / 20 }));
        const setA = (v: number) => (ctl ? ctl.ampTo(v) : D({ type: 'setDriveAmp', cm: Math.round(v * 10) / 10 }));
        hold('fUp', `▲ ${t('f14.act.freqUp', { hz: fmt(d.freqHz, 2) })}`, () => void setF(get().driver.freqHz + 0.05), 200);
        hold('fDown', `▼ ${t('f14.act.freqDown')}`, () => void setF(get().driver.freqHz - 0.05), 200);
        hold('aUp', `▲ ${t('f14.act.ampUp', { cm: fmt(d.ampCm, 1) })}`, () => void setA(get().driver.ampCm + 0.1), 200);
        hold('aDown', `▼ ${t('f14.act.ampDown')}`, () => void setA(get().driver.ampCm - 0.1), 200);
        toggle('clutch', d.clutch, 'f14.act.clutchOn', 'f14.act.clutchOff', { type: 'setClutch', on: !d.clutch });
        toggle('power', d.on, 'f14.act.motorOn', 'f14.act.motorOff', { type: 'motorPower', on: !d.on });
        eye('motor01');
        break;
      }
      case 'stops':
        toggle('stops', w.stops.mounted, 'f14.act.mountStops', 'f14.act.removeStops', { type: 'mountStops', on: !w.stops.mounted });
        break;
      case 'cover':
        btn('cover', t(w.coverClosed ? 'f14.act.openCover' : 'f14.act.closeCover'), () => D({ type: 'setCover', closed: !w.coverClosed }), w.coverClosed ? 'btn ghost' : 'btn primary');
        break;
      case 'camera':
        toggle('connC', c.connected, 'f14.act.plug', 'f14.act.unplug', { type: 'connectCamera', on: !c.connected });
        hold('tiltL', `↶ ${t('f14.act.tilt', { deg: fmt(c.tiltDeg, 1) })}`, () => void D({ type: 'tiltCamera', deg: get().camera.tiltDeg - 0.5 }), 200);
        hold('tiltR', `↷ ${t('f14.act.tiltR')}`, () => void D({ type: 'tiltCamera', deg: get().camera.tiltDeg + 0.5 }), 200);
        btn('cal', t('f14.act.calibrate'), () => D({ type: 'calibrateCamera' }));
        btn('zero', t('f14.act.zero'), () => D({ type: 'zeroCamera' }));
        break;
      case 'card':
        toggle('card', c.card, 'f14.act.cardIn', 'f14.act.cardOut', { type: 'placeCard', on: !c.card });
        break;
      case 'accel':
        toggle('connA', w.accelConnected, 'f14.act.plug', 'f14.act.unplug', { type: 'connectAccel', on: !w.accelConnected });
        break;
      case 'force':
        toggle('connF', w.force.connected, 'f14.act.plug', 'f14.act.unplug', { type: 'connectForce', on: !w.force.connected });
        btn('zeroF', t('f14.act.zeroForce'), () => D({ type: 'zeroForce' }));
        read('force', t('f14.act.readForce'), ctl ? () => ctl.readForce() : undefined, { type: 'readForce' });
        break;
      case 'logger': {
        const rates = w.params.rates;
        const next = rates[(rates.indexOf(c.rateHz) + 1) % rates.length];
        btn('rec', t(recordingF14(w) ? 'f14.act.stopRec' : 'f14.act.startRec'), () => D({ type: recordingF14(w) ? 'stopRecording' : 'startRecording' }), 'btn primary');
        btn('rate', t('f14.act.rate', { hz: next }), () => D({ type: 'setRate', hz: next }));
        const nr = (c.rangeIdx + 1) % w.params.camera.ranges.length;
        btn('range', t('f14.act.range', { cm: Math.round(w.params.camera.ranges[nr] * 100) }), () => D({ type: 'setRange', idx: nr }));
        btn('zero', t('f14.act.zero'), () => D({ type: 'zeroCamera' }));
        btn('zeroF', t('f14.act.zeroForce'), () => D({ type: 'zeroForce' }));
        read('pos', t('f14.act.readPosition'), ctl ? () => ctl.readPosition() : undefined, { type: 'readPosition' });
        read('force', t('f14.act.readForce'), ctl ? () => ctl.readForce() : undefined, { type: 'readForce' });
        if (w.runOrder.length && !recordingF14(w)) {
          read('speed', t('f14.act.readSpeed'), ctl ? () => ctl.readSpeed(1) : undefined, { type: 'readSpeed', n: 1, run: lastRun() });
          read('settle', t('f14.act.readSettle'), ctl ? () => ctl.readSettle() : undefined, { type: 'readSettle', run: lastRun() });
          read('steady', t('f14.act.readSteady'), ctl ? () => ctl.readSteady() : undefined, { type: 'readSteady', run: lastRun() });
        }
        lens('logger01', t('f14.act.screen'));
        eye('logger01');
        break;
      }
    }
    btn('insp', `🔍 ${t('f14.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f14.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f14.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (busy && gliderMovingF14(w) && o?.kind !== 'glider') btn('stopAll', `■ ${t('f14.act.stopGlider')}`, () => D({ type: 'stopGlider' }), 'btn ghost');
  if (w.driver.on && o?.kind !== 'motor') btn('motorOff', `■ ${t('f14.act.motorOff')}`, () => D({ type: 'motorPower', on: false }), 'btn ghost');

  const desc = id ? describeObjectF14(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f14.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f14.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
