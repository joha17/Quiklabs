import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF29 } from './store';
import { describeObjectF29 } from './describe';
import { HoldButton } from './ui';
import type { F29Command } from '../../simulation/f29-world/commands';
import type { BeamName, CarriageId, FilterColor } from '../../simulation/f29-world/types';
import { beamPsiF29, traceF29 } from '../../simulation/f29-world/world';
import { homeOf } from '../../engine/f29/layout';
import { eyeTargetFor } from './LensF29';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
const FILTERS: FilterColor[] = ['none', 'red', 'green', 'blue'];
const CARRIAGE_OF: Record<string, CarriageId> = { holder01: 'mirror', screen01: 'screen', objlamp01: 'object' };

/**
 * Panel de acciones de F29: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (el disco de a 0,5°, el fotómetro de a 0,5°, los carros de a 0,1 cm, el tornillo de
 * puntería de a 0,05 cm); no es un atajo científico: no hay «medir n» ni «buscar el foco».
 */
export function ActionPanelF29() {
  const { t } = useTranslation();
  useF29((s) => s.version);
  const rt = useF29((s) => s.runtime);
  const stage = useF29((s) => s.stage);
  const sel = useF29((s) => s.selected);
  const held = useF29((s) => s.held);
  const dispatch = useF29((s) => s.dispatch);
  const toast = useF29((s) => s.toast);
  const demo = useF29((s) => !!s.demo);
  const setSettings = useF29((s) => s.setSettings);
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
      const k = `f29.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f29.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F29Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f29.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const get = () => useF29.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F29Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F29Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');

  /** Disco: giro desde el panel (los mismos comandos que el arrastre del borde). */
  const rotate = (deg: number) => (ctl ? ctl.rotateDiscTo(deg) : D({ type: 'rotatePlatform', deg: Math.round(deg * 2) / 2 }));
  const moveDet = (deg: number) => (ctl ? ctl.detectorTo(deg) : D({ type: 'moveDetector', deg: Math.round(deg * 2) / 2 }));
  const moveCar = (c: CarriageId, cm: number) => (ctl ? ctl.carriageTo(c, cm) : D({ type: 'moveCarriage', id: c, cm: Math.round(cm * 10) / 10 }));
  const readBeam = (b: BeamName, ref: 'normal' | 'surface' = 'normal') => (ctl ? ctl.readAngle(b, ref) : D({ type: 'readAngle', beam: b, ref, viewDeg: 0 }));
  /** Soltar una pieza en el aire, sobre la mesada (el gesto que la daña, F29-E13). */
  const dropInAir = (oid: string) => {
    const h = homeOf(oid);
    const r = D({ type: 'setPose', id: oid, pose: { x: h.x, y: h.y, z: 12, rotationRad: 0 }, support: 'hand' });
    if (r && r.ok) D({ type: 'setPose', id: oid, pose: { x: h.x, y: h.y, z: 12, rotationRad: 0 }, support: 'bench' });
    return r;
  };
  const carriageButtons = (oid: string) => {
    const c = CARRIAGE_OF[oid];
    const car = w.bench.carriages[c];
    toggle('clamp', car.clamped, 'f29.act.clamp', 'f29.act.unclamp', { type: 'clampCarriage', id: c, on: !car.clamped });
    hold('fwd', `→ ${t('f29.act.carRight', { cm: fmt(car.s, 1) })}`, () => void moveCar(c, get().bench.carriages[c].s + 0.1), 120);
    hold('back', `← ${t('f29.act.carLeft')}`, () => void moveCar(c, get().bench.carriages[c].s - 0.1), 120);
    hold('fwd10', `⏩ +1 cm`, () => void moveCar(c, get().bench.carriages[c].s + 1), 160);
    hold('back10', `⏪ −1 cm`, () => void moveCar(c, get().bench.carriages[c].s - 1), 160);
    read('rail', t('f29.act.readRail'), ctl ? () => ctl.readRail(c) : undefined, { type: 'readRail', target: c, viewDeg: 0 });
  };

  if (id && o) {
    const L = w.lamp;
    const pl = w.platform;
    const d = w.detector;
    const b = w.bench;
    switch (o.kind) {
      case 'lamp': {
        toggle('power', L.on, 'f29.act.lampOn', 'f29.act.lampOff', { type: 'lampPower', on: !L.on });
        const nf = FILTERS[(FILTERS.indexOf(L.filter) + 1) % FILTERS.length];
        btn('filter', t('f29.act.filter', { f: t(`f29.desc.filter_${nf}`) }), () => D({ type: 'setFilter', filter: nf }));
        btn('slit', t(L.slit === 'single' ? 'f29.act.slitMulti' : 'f29.act.slitSingle'), () => D({ type: 'setSlit', slit: L.slit === 'single' ? 'multi' : 'single' }));
        const aim = (cm: number) => (ctl ? ctl.aimTo(cm) : D({ type: 'setAim', cm: Math.round(cm * 20) / 20 }));
        hold('aimL', `◀ ${t('f29.act.aimLeft', { cm: fmt(L.aimCm, 2) })}`, () => void aim(get().lamp.aimCm + 0.05), 160);
        hold('aimR', `▶ ${t('f29.act.aimRight')}`, () => void aim(get().lamp.aimCm - 0.05), 160);
        if (o.support === 'hand') btn('lower', t('f29.act.lampLower'), () => D({ type: 'setPose', id: 'lamp01', pose: { ...homeOf('lamp01'), rotationRad: 0 }, support: 'bench' }), 'btn primary');
        else btn('lift', t('f29.act.lampLift'), () => D({ type: 'setPose', id: 'lamp01', pose: { ...homeOf('lamp01'), z: 8, rotationRad: 0 }, support: 'hand' }), 'btn ghost');
        break;
      }
      case 'platform': {
        toggle('lock', pl.locked, 'f29.act.lock', 'f29.act.unlock', { type: 'lockPlatform', on: !pl.locked });
        hold('rotP', `↺ ${t('f29.act.rotatePlus', { deg: fmt(pl.angleDeg, 1) })}`, () => void rotate(get().platform.angleDeg + 0.5), 140);
        hold('rotM', `↻ ${t('f29.act.rotateMinus')}`, () => void rotate(get().platform.angleDeg - 0.5), 140);
        btn('rotP5', '↺ +5°', () => rotate(get().platform.angleDeg + 5));
        btn('rotM5', '↻ −5°', () => rotate(get().platform.angleDeg - 5));
        if (pl.item === 'none') {
          btn('putM', t('f29.act.placeMirror'), () => D({ type: 'placeElement', item: 'mirror', on: true }), 'btn primary');
          btn('putB', t('f29.act.placeBlock'), () => D({ type: 'placeElement', item: 'block', on: true }), 'btn primary');
        } else {
          btn('center', t('f29.act.center'), () => D({ type: 'centerElement' }));
          btn('align', t('f29.act.align'), () => (ctl ? ctl.send({ type: 'alignElement', viewDeg: Math.round(ctl.viewOfElement() * 10) / 10 }) : D({ type: 'alignElement', viewDeg: 0 })));
          hold('skewP', `↺ ${t('f29.act.skewPlus', { deg: fmt(pl.skewDeg, 1) })}`, () => void D({ type: 'rotateElement', deg: get().platform.skewDeg + 0.5 }), 300);
          hold('skewM', `↻ ${t('f29.act.skewMinus')}`, () => void D({ type: 'rotateElement', deg: get().platform.skewDeg - 0.5 }), 300);
          toggle('screw', pl.screwed, 'f29.act.screw', 'f29.act.unscrew', { type: 'screwElement', on: !pl.screwed });
          if (pl.item === 'block') btn('flip', t(pl.orient === 'flat' ? 'f29.act.flipCurved' : 'f29.act.flipFlat'), () => D({ type: 'flipBlock' }));
          btn('remove', t('f29.act.removeElement'), () => D({ type: 'placeElement', item: pl.item as 'mirror' | 'block', on: false }), 'btn ghost');
        }
        read('inc', t('f29.act.readIncident'), ctl ? () => ctl.readAngle('incident') : undefined, { type: 'readAngle', beam: 'incident', ref: 'normal', viewDeg: 0 });
        if (pl.item !== 'none') read('refl', t('f29.act.readReflected'), () => readBeam('reflected'), { type: 'readAngle', beam: 'reflected', ref: 'normal', viewDeg: 0 });
        if (pl.item === 'block') {
          read('refr', t('f29.act.readRefracted'), () => readBeam('refracted'), { type: 'readAngle', beam: 'refracted', ref: 'normal', viewDeg: 0 });
          read('crit', t('f29.act.readCritical'), ctl ? () => ctl.readCritical() : undefined, { type: 'readCritical', viewDeg: 0 });
        }
        if (pl.item !== 'none') btn('surf', t('f29.act.readSurface'), () => readBeam('reflected', 'surface'), 'btn ghost');
        eye('platform01');
        lens('disc', t('f29.act.discLens'));
        break;
      }
      case 'planeMirror':
      case 'block': {
        const item = o.kind === 'planeMirror' ? 'mirror' : 'block';
        if (o.support === 'platform01') btn('remove', t('f29.act.removeElement'), () => D({ type: 'placeElement', item, on: false }), 'btn ghost');
        else {
          btn('put', t('f29.act.putOnDisc'), () => D({ type: 'placeElement', item, on: true }), 'btn primary');
          btn('drop', t('f29.act.dropInAir'), () => dropInAir(id), 'btn ghost');
        }
        break;
      }
      case 'detector': {
        hold('detP', `↺ ${t('f29.act.detPlus', { deg: fmt(d.psiDeg, 1) })}`, () => void moveDet(get().detector.psiDeg + 0.5), 140);
        hold('detM', `↻ ${t('f29.act.detMinus')}`, () => void moveDet(get().detector.psiDeg - 0.5), 140);
        for (const beam of ['incident', 'reflected', 'refracted'] as BeamName[]) {
          const psi = beamPsiF29(w, beam);
          if (Number.isFinite(psi) && !(beam === 'reflected' && pl.item === 'none')) btn(`to${beam}`, t(`f29.act.detTo.${beam}`), () => moveDet(psi));
        }
        btn('flip', t('f29.act.flipDetector'), () => D({ type: 'flipDetector' }), 'btn ghost');
        read('int', t('f29.act.readIntensity'), ctl ? () => ctl.readIntensity() : undefined, { type: 'readIntensity' });
        break;
      }
      case 'meter':
        toggle('power', d.on, 'f29.act.meterOn', 'f29.act.meterOff', { type: 'detectorPower', on: !d.on });
        toggle('plug', d.connected, 'f29.act.plug', 'f29.act.unplug', { type: 'connectDetector', on: !d.connected });
        btn('zero', t('f29.act.zero'), () => D({ type: 'zeroDetector' }));
        btn('range', t(d.range === 'high' ? 'f29.act.rangeLow' : 'f29.act.rangeHigh'), () => D({ type: 'setRange', range: d.range === 'high' ? 'low' : 'high' }));
        read('int', t('f29.act.readIntensity'), ctl ? () => ctl.readIntensity() : undefined, { type: 'readIntensity' });
        eye('meter01');
        lens('meter01', t('f29.act.meterLens'));
        break;
      case 'mirrorHolder':
        if (b.mounted === 'none') {
          btn('mC', t('f29.act.mountConcave'), () => D({ type: 'mountMirror', which: 'concave' }), 'btn primary');
          btn('mV', t('f29.act.mountConvex'), () => D({ type: 'mountMirror', which: 'convex' }));
        } else btn('unmount', t('f29.act.unmount'), () => D({ type: 'mountMirror', which: 'none' }), 'btn ghost');
        btn('ap', t(b.aperture === 'large' ? 'f29.act.apertureSmall' : 'f29.act.apertureLarge'), () => D({ type: 'setAperture', size: b.aperture === 'large' ? 'small' : 'large' }));
        carriageButtons(id);
        eye('holder01');
        break;
      case 'screen':
        carriageButtons(id);
        read('img', t('f29.act.readImage'), ctl ? () => ctl.readImage() : undefined, { type: 'readImage' });
        eye('screen01');
        lens('screen01', t('f29.act.screenLens'));
        break;
      case 'objectLamp':
        toggle('obj', b.objLampOn, 'f29.act.objOn', 'f29.act.objOff', { type: 'objectLamp', on: !b.objLampOn });
        carriageButtons(id);
        eye('objlamp01');
        break;
      case 'sphericalMirror': {
        const which = id === 'concave01' ? 'concave' : 'convex';
        if (o.support === 'holder01') btn('unmount', t('f29.act.unmount'), () => D({ type: 'mountMirror', which: 'none' }), 'btn ghost');
        else {
          btn('mount', t('f29.act.mountHere'), () => D({ type: 'mountMirror', which }), 'btn primary');
          btn('drop', t('f29.act.dropInAir'), () => dropInAir(id), 'btn ghost');
        }
        break;
      }
      case 'lens':
        btn('mount', t('f29.act.mountHere'), () => D({ type: 'mountMirror', which: 'lens' }));
        btn('drop', t('f29.act.dropInAir'), () => dropInAir(id), 'btn ghost');
        break;
    }
    btn('insp', `🔍 ${t('f29.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f29.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f29.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (w.lamp.on && o?.kind !== 'lamp') btn('lampOff', `■ ${t('f29.act.lampOff')}`, () => D({ type: 'lampPower', on: false }), 'btn ghost');

  const tir = w.platform.item === 'block' && w.lamp.on && traceF29(w).tir;
  const desc = id ? describeObjectF29(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f29.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f29.act.none')}{tir ? ` ${t('f29.act.tirNote')}` : ''}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
