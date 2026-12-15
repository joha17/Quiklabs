import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF30 } from './store';
import { describeObjectF30 } from './describe';
import { HoldButton } from './ui';
import type { F30Command } from '../../simulation/f30-world/commands';
import type { SourceModule } from '../../simulation/f30-world/types';
import { scanningF30 } from '../../simulation/f30-world/world';
import { eyeTargetFor, lensFor } from './LensF30';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const MODULES: SourceModule[] = ['red', 'green', 'violet', 'white'];

/**
 * Panel de acciones de F30: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (el tambor del micrómetro de a 0,005 mm, la diapositiva de a 0,5 mm, la platina de a
 * 0,1 mm, el carro de a 1 cm, los tornillos de a 0,1 vuelta); no hay «medir λ» ni «buscar el mínimo».
 */
export function ActionPanelF30() {
  const { t } = useTranslation();
  useF30((s) => s.version);
  const rt = useF30((s) => s.runtime);
  const stage = useF30((s) => s.stage);
  const sel = useF30((s) => s.selected);
  const held = useF30((s) => s.held);
  const dispatch = useF30((s) => s.dispatch);
  const toast = useF30((s) => s.toast);
  const demo = useF30((s) => !!s.demo);
  const setSettings = useF30((s) => s.setSettings);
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
      const k = `f30.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f30.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F30Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f30.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string | null) => btn('lens', `📈 ${t('f30.act.lens')}`, () => setSettings({ lens: lensFor(target) }), 'btn ghost');
  const get = () => useF30.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F30Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F30Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
  const scanning = !!scanningF30(w);

  if (id && o) {
    switch (o.kind) {
      case 'laser': {
        const s = w.source;
        toggle('key', s.on, 'f30.act.laserOn', 'f30.act.laserOff', { type: 'laserPower', on: !s.on });
        toggle('shutter', s.shutterOpen, 'f30.act.shutterOpen', 'f30.act.shutterClose', { type: 'setShutter', open: !s.shutterOpen });
        const next = MODULES[(MODULES.indexOf(s.module) + 1) % MODULES.length];
        btn('module', t('f30.act.module', { m: t(`f30.module.${next}`) }), () => (ctl ? ctl.cycleModule() : D({ type: 'selectModule', module: next })));
        const screw = (sc: 'lateral' | 'tilt', d: number) => (ctl ? ctl.screw(sc, d) : D({ type: 'turnScrew', screw: sc, delta: d }));
        hold('latP', `↻ ${t('f30.act.lateralPlus')}`, () => void screw('lateral', 0.1), 250);
        hold('latM', `↺ ${t('f30.act.lateralMinus')}`, () => void screw('lateral', -0.1), 250);
        hold('tiltP', `↻ ${t('f30.act.tiltPlus')}`, () => void screw('tilt', 0.1), 250);
        hold('tiltM', `↺ ${t('f30.act.tiltMinus')}`, () => void screw('tilt', -0.1), 250);
        read('lambda', t('f30.act.readLambda'), ctl ? () => ctl.readWavelength() : undefined, { type: 'readWavelength' });
        eye('laser01');
        break;
      }
      case 'holder':
        if (w.holder.module === 'single') btn('outS', t('f30.act.removeSingle'), () => D({ type: 'removeModule', id: 'single01' }), 'btn ghost');
        if (w.holder.module === 'double') btn('outD', t('f30.act.removeDouble'), () => D({ type: 'removeModule', id: 'double01' }), 'btn ghost');
        if (w.holder.module === 'none') {
          btn('inS', t('f30.act.insertSingle'), () => D({ type: 'insertModule', id: 'single01' }), 'btn primary');
          btn('inD', t('f30.act.insertDouble'), () => D({ type: 'insertModule', id: 'double01' }));
        }
        break;
      case 'single':
        if (w.single.place !== 'holder') btn('inS', t('f30.act.insertSingle'), () => D({ type: 'insertModule', id: 'single01' }), 'btn primary');
        else {
          const setA = (v: number) => (ctl ? ctl.micrometerTo(v) : D({ type: 'setMicrometer', mm: Math.max(0, Math.round(v * 1000) / 1000) }));
          hold('aUp', `▲ ${t('f30.act.widthUp', { mm: fmt(w.single.widthMm, 3) })}`, () => void setA(get().single.widthMm + 0.005), 150);
          hold('aDown', `▼ ${t('f30.act.widthDown')}`, () => void setA(get().single.widthMm - 0.005), 150);
          read('width', t('f30.act.readWidth'), ctl ? () => ctl.readMicrometer() : undefined, { type: 'readMicrometer' });
          btn('outS', t('f30.act.removeSingle'), () => D({ type: 'removeModule', id: 'single01' }), 'btn ghost');
          eye('single01');
        }
        break;
      case 'double':
        if (w.double.place !== 'holder') btn('inD', t('f30.act.insertDouble'), () => D({ type: 'insertModule', id: 'double01' }), 'btn primary');
        else {
          const setP = (v: number) => (ctl ? ctl.slideTo(v) : D({ type: 'setSlide', mm: Math.round(v * 100) / 100 }));
          hold('pUp', `▲ ${t('f30.act.slideUp', { mm: fmt(w.double.posMm, 1) })}`, () => void setP(get().double.posMm + 0.5), 200);
          hold('pDown', `▼ ${t('f30.act.slideDown')}`, () => void setP(get().double.posMm - 0.5), 200);
          read('label', t('f30.act.readLabel'), ctl ? () => ctl.readSlideLabel() : undefined, { type: 'readSlideLabel' });
          btn('outD', t('f30.act.removeDouble'), () => D({ type: 'removeModule', id: 'double01' }), 'btn ghost');
          eye('double01');
        }
        break;
      case 'screen': {
        toggle('lock', w.screen.locked, 'f30.act.lock', 'f30.act.unlock', { type: 'lockScreen', on: !w.screen.locked });
        const setD = (v: number) => (ctl ? ctl.screenTo(v, 5) : D({ type: 'moveScreen', dCm: Math.round(v * 10) / 10, speedCmS: 5 }));
        if (!w.screen.locked) {
          hold('dUp', `→ ${t('f30.act.screenFar', { cm: fmt(w.screen.dCm, 0) })}`, () => void setD(get().screen.dCm + 1), 200);
          hold('dDown', `← ${t('f30.act.screenNear')}`, () => void setD(get().screen.dCm - 1), 200);
        }
        const setY = (v: number) => (ctl ? ctl.stageTo(v) : D({ type: 'moveStage', mm: Math.round(v * 100) / 100 }));
        hold('yUp', `▲ ${t('f30.act.stageUp', { mm: fmt(w.det.yMm, 2) })}`, () => void setY(get().det.yMm + 0.1), 120);
        hold('yDown', `▼ ${t('f30.act.stageDown')}`, () => void setY(get().det.yMm - 0.1), 120);
        btn('flip', t('f30.act.flip'), () => D({ type: 'flipDetector' }), 'btn ghost');
        read('spot', t('f30.act.readSpot'), ctl ? () => ctl.readSpot() : undefined, { type: 'readSpot' });
        read('dist', t('f30.act.readDistance'), ctl ? () => ctl.readDistance('slit') : undefined, { type: 'readDistance', from: 'slit' });
        eye('screen01');
        break;
      }
      case 'detector':
        toggle('plug', w.det.connected, 'f30.act.plug', 'f30.act.unplug', { type: 'connectDetector', on: !w.det.connected });
        btn('flip', t('f30.act.flip'), () => D({ type: 'flipDetector' }), 'btn ghost');
        read('int', t('f30.act.readIntensity'), ctl ? () => ctl.readIntensity() : undefined, { type: 'readIntensity' });
        break;
      case 'meter': {
        const m = w.meter;
        toggle('power', m.on, 'f30.act.meterOn', 'f30.act.meterOff', { type: 'meterPower', on: !m.on });
        btn('gUp', `▲ ${t('f30.act.gainUp', { g: m.gainIdx })}`, () => (ctl ? ctl.gainBy(1) : D({ type: 'setGain', idx: m.gainIdx + 1 })));
        btn('gDown', `▼ ${t('f30.act.gainDown')}`, () => (ctl ? ctl.gainBy(-1) : D({ type: 'setGain', idx: m.gainIdx - 1 })));
        btn('zero', t('f30.act.zero'), () => D({ type: 'zeroMeter' }));
        const steps = w.params.stage.steps;
        const ranges = w.params.stage.ranges;
        btn('step', t('f30.act.step', { mm: fmt(steps[(m.stepIdx + 1) % steps.length], 2) }), () => (ctl ? ctl.cycleStep() : D({ type: 'setStep', mm: steps[(m.stepIdx + 1) % steps.length] })));
        btn('range', t('f30.act.range', { mm: ranges[(m.rangeIdx + 1) % ranges.length] }), () => (ctl ? ctl.cycleRange() : D({ type: 'setRange', mm: ranges[(m.rangeIdx + 1) % ranges.length] })));
        btn('slow', t(m.slow ? 'f30.act.slowOff' : 'f30.act.slowOn'), () => D({ type: 'setSlow', on: !m.slow }), 'btn ghost');
        btn('scan', t(scanning ? 'f30.act.stopScan' : 'f30.act.startScan'), () => D({ type: scanning ? 'stopScan' : 'startScan' }), 'btn primary');
        read('int', t('f30.act.readIntensity'), ctl ? () => ctl.readIntensity() : undefined, { type: 'readIntensity' });
        lens('meter01');
        eye('meter01');
        break;
      }
      case 'lights':
        toggle('lights', w.lights.on, 'f30.act.lightsOn', 'f30.act.lightsOff', { type: 'roomLights', on: !w.lights.on });
        break;
      case 'tape':
        read('distS', t('f30.act.readDistance'), ctl ? () => ctl.readDistance('slit') : undefined, { type: 'readDistance', from: 'slit' });
        read('distC', t('f30.act.readDistanceCarriage'), ctl ? () => ctl.readDistance('carriage') : undefined, { type: 'readDistance', from: 'carriage' });
        eye('tape01');
        break;
      default:
        break;
    }
    btn('insp', `🔍 ${t('f30.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f30.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f30.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (w.source.on && w.source.shutterOpen && o?.kind !== 'laser') btn('shut', `■ ${t('f30.act.shutterClose')}`, () => D({ type: 'setShutter', open: false }), 'btn ghost');

  const desc = id ? describeObjectF30(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f30.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f30.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
