import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF15 } from './store';
import { describeObjectF15 } from './describe';
import { HoldButton } from './ui';
import type { F15Command } from '../../simulation/f15-world/commands';
import { forkAmpF15, recordingF15, stringMovingF15 } from '../../simulation/f15-world/world';
import { eyeTargetFor } from './LensF15';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F15: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (la tensión de a 0,5 N, la frecuencia de a 0,1 Hz, los sensores de a 0,5 cm, la
 * varilla del micrófono de a 1 cm); no es un atajo científico: no hay «medir v» ni «buscar el modo».
 */
export function ActionPanelF15() {
  const { t } = useTranslation();
  useF15((s) => s.version);
  const rt = useF15((s) => s.runtime);
  const stage = useF15((s) => s.stage);
  const sel = useF15((s) => s.selected);
  const held = useF15((s) => s.held);
  const dispatch = useF15((s) => s.dispatch);
  const toast = useF15((s) => s.toast);
  const demo = useF15((s) => !!s.demo);
  const setSettings = useF15((s) => s.setSettings);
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
      const k = `f15.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f15.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F15Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f15.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const busy = stringMovingF15(w) || w.exciter.on || !!recordingF15(w);
  const get = () => useF15.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F15Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const lastRun = () => {
    const g = get();
    return g.runOrder[g.runOrder.length - 1];
  };

  if (id && o) {
    const s = w.string;
    const e = w.exciter;
    const tb = w.tube;
    const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F15Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
    switch (o.kind) {
      case 'exciter':
        btn('flick', t('f15.act.flick'), () => (ctl ? ctl.send({ type: 'flickExciter', mm: 6 }, 'metal') : D({ type: 'flickExciter', mm: 6 })), 'btn primary');
        break;
      case 'string':
        if (!s.mounted || s.snapped) btn('mount', t('f15.act.mount'), () => D({ type: 'mountString', on: true }), 'btn primary');
        else {
          if (!e.on && !stringMovingF15(w)) {
            btn('pluckC', t('f15.act.pluckCenter'), () => D({ type: 'pluckString', xCm: 100, mm: 5 }), 'btn primary');
            btn('pluckQ', t('f15.act.pluckQuarter'), () => D({ type: 'pluckString', xCm: 50, mm: 5 }));
          }
          if (stringMovingF15(w)) btn('mute', t('f15.act.mute'), () => D({ type: 'muteString' }), 'btn ghost');
          btn('unmount', t('f15.act.unmount'), () => D({ type: 'mountString', on: false }), 'btn ghost');
        }
        btn('swap', t('f15.act.swap', { to: s.type === 'A' ? 'B' : 'A' }), () => D({ type: 'swapString', to: s.type === 'A' ? 'B' : 'A' }), 'btn ghost');
        break;
      case 'support': {
        toggle('secure', w.support.secured, 'f15.act.secure', 'f15.act.release', { type: 'secureSupport', on: !w.support.secured });
        const setT = (v: number) => (ctl ? ctl.tensionTo(v) : D({ type: 'setTension', n: Math.max(0, Math.round(v * 10) / 10) }));
        hold('tUp', `▲ ${t('f15.act.tensionUp', { n: fmt(s.tension, 1) })}`, () => void setT(get().string.tension + 0.5), 200);
        hold('tDown', `▼ ${t('f15.act.tensionDown')}`, () => void setT(get().string.tension - 0.5), 200);
        btn('end', t(s.farEnd === 'fixed' ? 'f15.act.toFree' : 'f15.act.toFixed'), () => D({ type: 'setFarEnd', end: s.farEnd === 'fixed' ? 'free' : 'fixed' }), 'btn ghost');
        break;
      }
      case 'dynamometer':
        btn('zeroD', t('f15.act.zeroDyn'), () => D({ type: 'zeroDynamometer' }));
        read('tension', t('f15.act.readTension'), ctl ? () => ctl.readTension() : undefined, { type: 'readTension' });
        eye('dyn01');
        break;
      case 'ruler':
        read('length', t('f15.act.readLength'), ctl ? () => ctl.readRuler('length') : undefined, { type: 'readRuler', target: 'length', viewDeg: 0 });
        eye('ruler01');
        break;
      case 'sensor': {
        const sid = id === 'sens1' ? 's1' : 's2';
        const se = w.sensors[sid];
        toggle('conn', se.connected, 'f15.act.plug', 'f15.act.unplug', { type: 'connectSensor', id: sid, on: !se.connected });
        hold('right', `→ ${t('f15.act.sensorRight', { cm: fmt(se.xCm, 1) })}`, () => void D({ type: 'moveSensor', id: sid, xCm: get().sensors[sid].xCm + 0.5 }), 160);
        hold('left', `← ${t('f15.act.sensorLeft')}`, () => void D({ type: 'moveSensor', id: sid, xCm: get().sensors[sid].xCm - 0.5 }), 160);
        if (Math.abs(se.tiltDeg) > 0.05) btn('level', t('f15.act.level', { deg: fmt(se.tiltDeg, 1) }), () => D({ type: 'tiltSensor', id: sid, deg: 0 }), 'btn ghost');
        btn('cal', t('f15.act.calibrate'), () => D({ type: 'calibrateSensor', id: sid }));
        read('pos', t('f15.act.readPos'), ctl ? () => ctl.readRuler(sid) : undefined, { type: 'readRuler', target: sid, viewDeg: 0 });
        eye(id);
        break;
      }
      case 'gauge':
        if (!w.gaugeIn) {
          btn('gauge0', t('f15.act.gaugeAt', { cm: 12 }), () => D({ type: 'placeGauge', on: true, seat: 0 }), 'btn primary');
          btn('gauge1', t('f15.act.gaugeAt', { cm: 188 }), () => D({ type: 'placeGauge', on: true, seat: 1 }));
        } else btn('gaugeOut', t('f15.act.gaugeOut'), () => D({ type: 'placeGauge', on: false }), 'btn ghost');
        break;
      case 'balance':
        btn('tare', t('f15.act.tare'), () => D({ type: 'tareBalance' }));
        read('mass', t('f15.act.readMass'), ctl ? () => ctl.readMass() : undefined, { type: 'readMass' });
        eye('balance01');
        break;
      case 'spool':
        toggle('sample', w.balance.sampleOn, 'f15.act.sampleOn', 'f15.act.sampleOff', { type: 'placeSample', on: !w.balance.sampleOn });
        break;
      case 'generator': {
        toggle('power', e.on, 'f15.act.genOn', 'f15.act.genOff', { type: 'vibratorPower', on: !e.on });
        const setF = (v: number) => (ctl ? ctl.frequencyTo(v) : D({ type: 'setFrequency', hz: Math.round(v * 10) / 10 }));
        const setA = (v: number) => (ctl ? ctl.ampTo(v) : D({ type: 'setDriveAmp', mm: Math.round(v * 100) / 100 }));
        hold('fUp', `▲ ${t('f15.act.freqUp', { hz: fmt(e.freqHz, 1) })}`, () => void setF(get().exciter.freqHz + 0.1), 150);
        hold('fDown', `▼ ${t('f15.act.freqDown')}`, () => void setF(get().exciter.freqHz - 0.1), 150);
        hold('fUp10', `⏫ +1 Hz`, () => void setF(get().exciter.freqHz + 1), 200);
        hold('fDown10', `⏬ −1 Hz`, () => void setF(get().exciter.freqHz - 1), 200);
        hold('aUp', `▲ ${t('f15.act.ampUp', { mm: fmt(e.ampMm, 2) })}`, () => void setA(get().exciter.ampMm + 0.05), 200);
        hold('aDown', `▼ ${t('f15.act.ampDown')}`, () => void setA(get().exciter.ampMm - 0.05), 200);
        read('drive', t('f15.act.readDrive'), ctl ? () => ctl.readDrive() : undefined, { type: 'readDrive' });
        eye('generator01');
        break;
      }
      case 'tube':
      case 'speaker':
        btn('fire', t('f15.act.fire'), () => D({ type: 'firePulse' }), 'btn primary');
        hold('spkBack', `← ${t('f15.act.speakerBack', { cm: fmt(tb.speakerCm, 1) })}`, () => void D({ type: 'moveSpeaker', cm: get().tube.speakerCm + 0.5 }), 200);
        hold('spkFwd', `→ ${t('f15.act.speakerFwd')}`, () => void D({ type: 'moveSpeaker', cm: get().tube.speakerCm - 0.5 }), 200);
        break;
      case 'mic':
        if (id === 'mic01') {
          toggle('connM', w.mics.mic1.connected, 'f15.act.plug', 'f15.act.unplug', { type: 'connectMic', id: 'mic1', on: !w.mics.mic1.connected });
          hold('micIn', `← ${t('f15.act.micIn', { cm: fmt(tb.micCm, 1) })}`, () => void D({ type: 'moveMic', cm: get().tube.micCm - 1 }), 160);
          hold('micOut', `→ ${t('f15.act.micOut')}`, () => void D({ type: 'moveMic', cm: get().tube.micCm + 1 }), 160);
          read('micPos', t('f15.act.readMic'), ctl ? () => ctl.readRuler('mic') : undefined, { type: 'readRuler', target: 'mic', viewDeg: 0 });
          eye('mic01');
        } else toggle('connM2', w.mics.mic2.connected, 'f15.act.plug', 'f15.act.unplug', { type: 'connectMic', id: 'mic2', on: !w.mics.mic2.connected });
        break;
      case 'cap':
        toggle('cap', tb.capped, 'f15.act.capOn', 'f15.act.capOff', { type: 'setCap', on: !tb.capped });
        break;
      case 'heater':
        toggle('heat', tb.heaterOn, 'f15.act.heatOn', 'f15.act.heatOff', { type: 'heaterPower', on: !tb.heaterOn });
        hold('spUp', `▲ ${t('f15.act.setpointUp', { c: fmt(tb.setpointC, 1) })}`, () => void D({ type: 'setSetpoint', c: get().tube.setpointC + 0.5 }), 200);
        hold('spDown', `▼ ${t('f15.act.setpointDown')}`, () => void D({ type: 'setSetpoint', c: get().tube.setpointC - 0.5 }), 200);
        break;
      case 'thermometer':
        toggle('connT', w.thermo.connected, 'f15.act.plug', 'f15.act.unplug', { type: 'connectThermo', on: !w.thermo.connected });
        read('temp', t('f15.act.readTemp'), ctl ? () => ctl.readTemperature() : undefined, { type: 'readTemperature' });
        eye('thermo01');
        break;
      case 'fork': {
        const fid = id as 'fork1' | 'fork2';
        const ringing = forkAmpF15(w, w.forks[fid]) > 0.02;
        btn('strike', t('f15.act.strike'), () => D({ type: 'strikeFork', id: fid, strength: 1 }), 'btn primary');
        if (ringing) btn('damp', t('f15.act.damp'), () => D({ type: 'dampFork', id: fid }), 'btn ghost');
        if (fid === 'fork2') {
          hold('rUp', `▲ ${t('f15.act.riderUp', { mm: fmt(w.forks.riderMm, 1) })}`, () => void D({ type: 'setRider', mm: get().forks.riderMm + 0.5 }), 200);
          hold('rDown', `▼ ${t('f15.act.riderDown')}`, () => void D({ type: 'setRider', mm: get().forks.riderMm - 0.5 }), 200);
        }
        break;
      }
      case 'mallet':
        break;
      case 'logger': {
        const L = w.logger;
        const rates = w.params.rates;
        const next = rates[(rates.indexOf(L.rateHz) + 1) % rates.length];
        const inputs = ['string', 'tube', 'forks'] as const;
        const nextIn = inputs[(inputs.indexOf(L.input) + 1) % inputs.length];
        btn('rec', t(recordingF15(w) ? 'f15.act.stopRec' : 'f15.act.startRec'), () => D({ type: recordingF15(w) ? 'stopRecording' : 'startRecording' }), 'btn primary');
        btn('input', t('f15.act.input', { input: t(`f15.input.${nextIn}`) }), () => D({ type: 'setInput', input: nextIn }));
        btn('rate', t('f15.act.rate', { hz: next }), () => D({ type: 'setRate', hz: next }));
        btn('trig', t(L.trigger ? 'f15.act.trigOff' : 'f15.act.trigOn'), () => D({ type: 'setTrigger', on: !L.trigger }));
        const nr = (L.rangeIdx + 1) % w.params.sensor.ranges.length;
        btn('range', t('f15.act.range', { mm: Math.round(w.params.sensor.ranges[nr] * 1000) }), () => D({ type: 'setRange', idx: nr }));
        btn('gain', t(L.gain === 'low' ? 'f15.act.gainHigh' : 'f15.act.gainLow'), () => D({ type: 'setGain', gain: L.gain === 'low' ? 'high' : 'low' }));
        btn('zero', t('f15.act.zeroSensors'), () => D({ type: 'zeroSensors' }));
        if (w.runOrder.length && !recordingF15(w)) {
          const r = w.runs[lastRun()];
          if (r?.input === 'string') {
            read('arrA', t('f15.act.readArrival', { ch: 's1' }), ctl ? () => ctl.readArrival('s1', 1) : undefined, { type: 'readArrival', channel: 's1', n: 1, run: lastRun() });
            read('arrB', t('f15.act.readArrival', { ch: 's2' }), ctl ? () => ctl.readArrival('s2', 1) : undefined, { type: 'readArrival', channel: 's2', n: 1, run: lastRun() });
          }
          if (r?.input === 'tube') read('arrM', t('f15.act.readArrival', { ch: 'm1' }), ctl ? () => ctl.readArrival('m1', 1) : undefined, { type: 'readArrival', channel: 'm1', n: 1, run: lastRun() });
          if (r?.input === 'forks') read('freq', t('f15.act.readFreq'), ctl ? () => ctl.readFrequency() : undefined, { type: 'readFrequency', run: lastRun() });
        }
        lens('logger01', t('f15.act.screen'));
        eye('logger01');
        break;
      }
    }
    btn('insp', `🔍 ${t('f15.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f15.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f15.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (busy && stringMovingF15(w) && o?.kind !== 'string') btn('muteAll', `■ ${t('f15.act.mute')}`, () => D({ type: 'muteString' }), 'btn ghost');
  if (w.exciter.on && o?.kind !== 'generator') btn('genOff', `■ ${t('f15.act.genOff')}`, () => D({ type: 'vibratorPower', on: false }), 'btn ghost');

  const desc = id ? describeObjectF15(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f15.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f15.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
