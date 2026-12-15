import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF28 } from './store';
import { describeObjectF28 } from './describe';
import { HoldButton } from './ui';
import type { F28Command } from '../../simulation/f28-world/commands';
import type { RailSeat } from '../../simulation/f28-world/types';
import { eyeTargetFor } from './LensF28';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F28: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (el brazo de a 0,01°, 0,1° o 1°, la rendija de a 10 µm, el sensor de a 0,5 cm, el
 * aro de a 1°); no es un atajo científico: no hay «buscar la línea» ni «medir la pendiente».
 */
export function ActionPanelF28() {
  const { t } = useTranslation();
  useF28((s) => s.version);
  const rt = useF28((s) => s.runtime);
  const stage = useF28((s) => s.stage);
  const sel = useF28((s) => s.selected);
  const held = useF28((s) => s.held);
  const dispatch = useF28((s) => s.dispatch);
  const toast = useF28((s) => s.toast);
  const demo = useF28((s) => !!s.demo);
  const setSettings = useF28((s) => s.setSettings);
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
      const k = `f28.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f28.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F28Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f28.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const get = () => useF28.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F28Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F28Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');

  if (id && o) {
    const sp = w.spectro;
    const rl = w.rail;
    const lx = w.lux;
    switch (o.kind) {
      case 'hglamp':
        toggle('hg', w.hg.on, 'f28.act.hgOn', 'f28.act.hgOff', { type: 'hgPower', on: !w.hg.on });
        toggle('seat', w.hg.seated, 'f28.act.seat', 'f28.act.unseat', { type: 'placeSource', which: 'hg', on: !w.hg.seated });
        break;
      case 'fiber':
        toggle('seat', w.solar.fiberSeated, 'f28.act.seat', 'f28.act.unseat', { type: 'placeSource', which: 'fiber', on: !w.solar.fiberSeated });
        break;
      case 'slit':
        toggle('shutter', sp.shutter, 'f28.act.coverSlit', 'f28.act.uncoverSlit', { type: 'slitShutter', closed: !sp.shutter });
        hold('wUp', `▲ ${t('f28.act.slitWider', { um: sp.slitUm })}`, () => void (ctl ? ctl.slitTo(get().spectro.slitUm + 10) : D({ type: 'setSlit', um: get().spectro.slitUm + 10 })), 200);
        hold('wDown', `▼ ${t('f28.act.slitNarrower')}`, () => void (ctl ? ctl.slitTo(get().spectro.slitUm - 10) : D({ type: 'setSlit', um: get().spectro.slitUm - 10 })), 200);
        break;
      case 'grating':
        toggle('lock', sp.tableLocked, 'f28.act.lock', 'f28.act.unlock', { type: 'lockTable', on: !sp.tableLocked });
        hold('tUp', `↻ ${t('f28.act.tableCw')}`, () => void D({ type: 'rotateTable', deg: get().spectro.tableDeg + 0.1 }), 200);
        hold('tDown', `↺ ${t('f28.act.tableCcw')}`, () => void D({ type: 'rotateTable', deg: get().spectro.tableDeg - 0.1 }), 200);
        break;
      case 'arm': {
        const arm = (d: number) => () => void (ctl ? ctl.armTo(get().spectro.armDeg + d) : D({ type: 'rotateArm', deg: Math.round((get().spectro.armDeg + d) * 1000) / 1000 }));
        hold('a+1', '+1°', arm(1), 250);
        hold('a+01', '+0,1°', arm(0.1), 160);
        hold('a+001', '+0,01°', arm(0.01), 120);
        hold('a-001', '−0,01°', arm(-0.01), 120);
        hold('a-01', '−0,1°', arm(-0.1), 160);
        hold('a-1', '−1°', arm(-1), 250);
        read('angle', t('f28.act.readAngle'), ctl ? () => ctl.readAngle() : undefined, { type: 'readAngle' });
        break;
      }
      case 'readout':
        toggle('power', sp.power, 'f28.act.powerOn', 'f28.act.powerOff', { type: 'detectorPower', on: !sp.power });
        toggle('plug', sp.plugged, 'f28.act.plug', 'f28.act.unplug', { type: 'plugDetector', on: !sp.plugged });
        btn('gain', t('f28.act.gain', { g: sp.gain }), () => (ctl ? ctl.cycleGain() : D({ type: 'setGain', gain: sp.gain === 1 ? 10 : sp.gain === 10 ? 100 : 1 })));
        btn('zeroDark', t('f28.act.zeroDark'), () => D({ type: 'zeroDark' }));
        btn('zeroAngle', t('f28.act.zeroAngle'), () => D({ type: 'zeroAngle' }));
        read('angle', t('f28.act.readAngle'), ctl ? () => ctl.readAngle() : undefined, { type: 'readAngle' });
        eye('readout01');
        lens('readout01', t('f28.act.scan'));
        break;
      case 'solar':
        toggle('lamp', w.solar.lampOn, 'f28.act.lampOn', 'f28.act.lampOff', { type: 'solarLamp', on: !w.solar.lampOn });
        toggle('shutter', w.solar.shutter, 'f28.act.openShutter', 'f28.act.closeShutter', { type: 'solarShutter', open: !w.solar.shutter });
        btn('profile', t('f28.act.profile', { p: t(`f28.word.${w.solar.profile}`) }), () => (ctl ? ctl.cycleProfile() : D({ type: 'setProfile', profile: w.solar.profile === 'AM0' ? 'AM15' : w.solar.profile === 'AM15' ? 'X' : 'AM0' })));
        btn('label', `🏷 ${t('f28.act.readLabel')}`, () => {
          D({ type: 'inspect', target: 'solar01' });
          setSettings({ lens: 'solar01' });
        }, 'btn ghost');
        btn('look', `👀 ${t('f28.act.lookInto')}`, () => D({ type: 'eyeExposure', source: 'solar' }), 'btn ghost');
        break;
      case 'rail':
        read('rs', t('f28.act.readSensorPos'), ctl ? () => ctl.readRuler('sensor') : undefined, { type: 'readRuler', target: 'sensor', viewDeg: 0 });
        read('rf', t('f28.act.readFilament'), ctl ? () => ctl.readRuler('filament') : undefined, { type: 'readRuler', target: 'filament', viewDeg: 0 });
        btn('rh', t('f28.act.readHousing'), () => (ctl ? ctl.readRuler('housing') : D({ type: 'readRuler', target: 'housing', viewDeg: 0 })), 'btn ghost');
        eye('rail01');
        break;
      case 'bulb':
      case 'panel':
        if (rl.source !== o.kind) btn('swap', t('f28.act.mountSource'), () => D({ type: 'swapRailSource' }), 'btn primary');
        break;
      case 'supply': {
        toggle('power', rl.supplyOn, 'f28.act.powerOn', 'f28.act.powerOff', { type: 'supplyPower', on: !rl.supplyOn });
        const setV = (v: number) => (ctl ? ctl.voltsTo(v) : D({ type: 'setVolts', v: Math.round(v * 10) / 10 }));
        hold('vUp', `▲ ${t('f28.act.voltsUp', { v: fmt(rl.volts, 1) })}`, () => void setV(get().rail.volts + 0.1), 160);
        hold('vDown', `▼ ${t('f28.act.voltsDown')}`, () => void setV(get().rail.volts - 0.1), 160);
        lens('supply01', t('f28.act.display'));
        break;
      }
      case 'luxhead':
        hold('right', `→ ${t('f28.act.sensorAway')}`, () => void D({ type: 'moveSensor', cm: get().rail.sensorCm + 0.5 }), 120);
        hold('left', `← ${t('f28.act.sensorCloser')}`, () => void D({ type: 'moveSensor', cm: get().rail.sensorCm - 0.5 }), 120);
        btn('r5', '+5 cm', () => D({ type: 'moveSensor', cm: get().rail.sensorCm + 5 }), 'btn ghost');
        btn('l5', '−5 cm', () => D({ type: 'moveSensor', cm: get().rail.sensorCm - 5 }), 'btn ghost');
        hold('hCw', `↻ ${t('f28.act.headCw')}`, () => void D({ type: 'rotateHead', deg: get().rail.headDeg + 1 }), 160);
        hold('hCcw', `↺ ${t('f28.act.headCcw')}`, () => void D({ type: 'rotateHead', deg: get().rail.headDeg - 1 }), 160);
        if (Math.abs(rl.headDeg) > 0.05) btn('level', t('f28.act.headFace'), () => D({ type: 'rotateHead', deg: 0 }), 'btn ghost');
        toggle('cap', lx.capOn, 'f28.act.capOn', 'f28.act.capOff', { type: 'placeCap', on: !lx.capOn });
        read('rs', t('f28.act.readSensorPos'), ctl ? () => ctl.readRuler('sensor') : undefined, { type: 'readRuler', target: 'sensor', viewDeg: 0 });
        break;
      case 'cap':
        toggle('cap', lx.capOn, 'f28.act.capOn', 'f28.act.capOff', { type: 'placeCap', on: !lx.capOn });
        break;
      case 'luxmeter':
        toggle('power', lx.power, 'f28.act.powerOn', 'f28.act.powerOff', { type: 'luxPower', on: !lx.power });
        toggle('plug', lx.plugged, 'f28.act.plug', 'f28.act.unplug', { type: 'plugLux', on: !lx.plugged });
        btn('mode', t(lx.mode === 'lux' ? 'f28.act.toIrr' : 'f28.act.toLux'), () => D({ type: 'setLuxMode', mode: lx.mode === 'lux' ? 'irr' : 'lux' }));
        btn('range', t('f28.act.range', { r: w.params.lux.ranges[Math.min(lx.rangeIdx, w.params.lux.ranges.length - 1)] }), () => (ctl ? ctl.cycleRange() : D({ type: 'setLuxRange', idx: (lx.rangeIdx + 1) % w.params.lux.ranges.length })));
        btn('zero', t('f28.act.zeroLux'), () => D({ type: 'zeroLux' }));
        read('light', t('f28.act.readLight'), ctl ? () => ctl.readLight() : undefined, { type: 'readLight' });
        eye('lux01');
        break;
      case 'polarizer': {
        const pid = id as 'pol1' | 'pol2';
        const q = w.pols[pid];
        if (!q.seat) {
          for (const s of ['p1', 'p2'] as RailSeat[]) btn(`seat${s}`, t('f28.act.toSeat', { s: t(`f28.word.${s}`) }), () => D({ type: 'placeOptic', id: pid, seat: s }), 'btn primary');
        } else btn('tray', t('f28.act.toTray'), () => D({ type: 'placeOptic', id: pid, seat: null }), 'btn ghost');
        hold('cw', `↻ ${t('f28.act.ringCw', { deg: fmt(q.deg, 0) })}`, () => void D({ type: 'rotatePolarizer', id: pid, deg: get().pols[pid].deg + 1 }), 120);
        hold('ccw', `↺ ${t('f28.act.ringCcw')}`, () => void D({ type: 'rotatePolarizer', id: pid, deg: get().pols[pid].deg - 1 }), 120);
        btn('p15', '+15°', () => D({ type: 'rotatePolarizer', id: pid, deg: get().pols[pid].deg + 15 }), 'btn ghost');
        read('ring', t('f28.act.readRing'), ctl ? () => ctl.readRing(pid) : undefined, { type: 'readRing', id: pid });
        if (pid === 'pol2') eye('pol2');
        break;
      }
      case 'filter':
        if (!w.filter.seat) btn('seat', t('f28.act.toSeat', { s: t('f28.word.f') }), () => D({ type: 'placeOptic', id: 'filter01', seat: 'f' }), 'btn primary');
        else btn('tray', t('f28.act.toTray'), () => D({ type: 'placeOptic', id: 'filter01', seat: null }), 'btn ghost');
        for (const c of ['red', 'green', 'blue'] as const) if (c !== w.filter.color) btn(`c${c}`, t('f28.act.color', { c: t(`f28.word.${c}`) }), () => D({ type: 'setFilter', color: c }));
        break;
      case 'lights':
        toggle('lights', rl.roomLights, 'f28.act.lightsOn', 'f28.act.lightsOff', { type: 'roomLights', on: !rl.roomLights });
        break;
    }
  }
  btn('close', `✅ ${t('f28.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f28.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (w.solar.shutter && o?.kind !== 'solar') btn('shutAll', `■ ${t('f28.act.closeShutter')}`, () => D({ type: 'solarShutter', open: false }), 'btn ghost');

  const desc = id ? describeObjectF28(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f28.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f28.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
