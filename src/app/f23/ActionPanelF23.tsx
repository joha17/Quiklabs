import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF23 } from './store';
import { describeObjectF23 } from './describe';
import { HoldButton } from './ui';
import type { F23Command } from '../../simulation/f23-world/commands';
import { cartMovingF23, recordingF23 } from '../../simulation/f23-world/world';
import { coilAt } from '../../simulation/f23-world/geometry';
import type { CoilId } from '../../simulation/f23-world/types';
import { eyeTargetFor } from './LensF23';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F23: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (el carro se empuja con la mano de a 2,5 cm cada 50 ms, ≈ 0,5 m/s; la bobina se corre
 * de a 0,5 cm); no es un atajo científico: no hay «medir la fem» ni «calcular el flujo».
 */
export function ActionPanelF23() {
  const { t } = useTranslation();
  useF23((s) => s.version);
  const rt = useF23((s) => s.runtime);
  const stage = useF23((s) => s.stage);
  const sel = useF23((s) => s.selected);
  const held = useF23((s) => s.held);
  const dispatch = useF23((s) => s.dispatch);
  const toast = useF23((s) => s.toast);
  const demo = useF23((s) => !!s.demo);
  const setSettings = useF23((s) => s.setSettings);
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
      const k = `f23.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f23.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F23Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f23.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const busy = cartMovingF23(w) || !!recordingF23(w);
  const get = () => useF23.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F23Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const lastRun = () => {
    const g = get();
    return g.runOrder[g.runOrder.length - 1];
  };

  if (id && o) {
    const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F23Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
    const cartX = () => get().cart.held ? get().cart.targetCm : get().cart.xCm;
    const drag = (dx: number) => (ctl ? ctl.nudgeCart(dx) : D({ type: 'dragCart', xCm: Math.round((cartX() + dx) * 100) / 100 }));
    switch (o.kind) {
      case 'cart':
        if (w.magnet.on !== 'hand') {
          hold('right', `→ ${t('f23.act.pushRight', { cm: fmt(w.cart.xCm, 1) })}`, () => void drag(2.5), 50);
          hold('left', `← ${t('f23.act.pushLeft')}`, () => void drag(-2.5), 50);
          if (w.cart.held) btn('release', t('f23.act.releaseCart'), () => D({ type: 'releaseCart' }), 'btn primary');
          if (cartMovingF23(w)) btn('stop', t('f23.act.stopCart'), () => (ctl ? ctl.stopCart() : D({ type: 'dragCart', xCm: w.cart.xCm })), 'btn ghost');
        } else btn('placeM', t('f23.act.placeMagnet'), () => (ctl ? ctl.magnet() : D({ type: 'placeMagnet', flipped: false, dropCm: 0.5 })), 'btn primary');
        toggle('clip', w.cart.clip, 'f23.act.clipOn', 'f23.act.clipOff', { type: 'setClip', on: !w.cart.clip });
        eye('cart01');
        break;
      case 'magnet':
        toggle('keeper', w.magnet.keeper, 'f23.act.keeperOn', 'f23.act.keeperOff', { type: 'setKeeper', on: !w.magnet.keeper });
        if (w.magnet.on === 'cart') btn('lift', t('f23.act.liftMagnet'), () => (ctl ? ctl.magnet() : D({ type: 'liftMagnet' })));
        else {
          btn('placeN', t('f23.act.placeNorth'), () => D({ type: 'placeMagnet', flipped: false, dropCm: 0.5 }), 'btn primary');
          btn('placeS', t('f23.act.placeSouth'), () => D({ type: 'placeMagnet', flipped: true, dropCm: 0.5 }));
        }
        break;
      case 'coil': {
        const cid = id as CoilId;
        const c = w.coils[cid];
        if (c.at === 'rack' || c.at === 'hand') {
          btn('mountMid', t('f23.act.mountMid'), () => D({ type: 'mountCoil', coil: cid, seat: 'mid', reversed: false }), 'btn primary');
          btn('mountMidR', t('f23.act.mountMidReversed'), () => D({ type: 'mountCoil', coil: cid, seat: 'mid', reversed: true }));
          btn('mountEnd', t('f23.act.mountEnd'), () => D({ type: 'mountCoil', coil: cid, seat: 'end', reversed: false }));
          btn('ohm', t('f23.act.measure', { coil: cid.slice(-1) }), () => (ctl ? ctl.measure(cid) : D({ type: 'measureResistance', coil: cid })), 'btn primary');
        } else {
          btn('unmount', t('f23.act.unmount'), () => D({ type: 'unmountCoil', coil: cid }), 'btn ghost');
          btn('flip', t(c.reversed ? 'f23.act.normalPlus' : 'f23.act.normalMinus'), () => D({ type: 'mountCoil', coil: cid, seat: c.at as 'mid' | 'end', reversed: !c.reversed }));
          const pr = w.probes.red.coil === cid && w.probes.black.coil === cid;
          btn('probes', t(pr ? 'f23.act.probesOff' : 'f23.act.probesOn'), () => {
            D({ type: 'connectProbe', probe: 'red', coil: pr ? null : cid, term: 'p' });
            return D({ type: 'connectProbe', probe: 'black', coil: pr ? null : cid, term: 'n' });
          }, pr ? 'btn ghost' : 'btn primary');
          btn('swapP', t('f23.act.probesSwap'), () => {
            D({ type: 'connectProbe', probe: 'red', coil: cid, term: 'n' });
            return D({ type: 'connectProbe', probe: 'black', coil: cid, term: 'p' });
          }, 'btn ghost');
        }
        break;
      }
      case 'stand': {
        const seat = id === 'stand_mid' ? 'mid' : 'end';
        toggle('screw', w.seats[seat].screwed, 'f23.act.screwOn', 'f23.act.screwOff', { type: 'setScrew', seat, on: !w.seats[seat].screwed });
        if (seat === 'mid' && !w.seats.mid.screwed) {
          const c = coilAt(w, 'mid');
          if (c) {
            hold('slR', `→ ${t('f23.act.slideRight', { cm: fmt(w.coils[c].offsetCm, 1) })}`, () => void D({ type: 'slideCoil', cm: get().coils[c].targetCm + 0.5 }), 160);
            hold('slL', `← ${t('f23.act.slideLeft')}`, () => void D({ type: 'slideCoil', cm: get().coils[c].targetCm - 0.5 }), 160);
            btn('slC', t('f23.act.slideCenter'), () => D({ type: 'slideCoil', cm: 0 }), 'btn ghost');
          }
        }
        eye('stand_mid');
        break;
      }
      case 'encoder':
        toggle('enc', w.encoder.connected, 'f23.act.plug', 'f23.act.unplug', { type: 'connectEncoder', on: !w.encoder.connected });
        btn('dir', t('f23.act.encDir', { dir: w.encoder.dir > 0 ? '+x' : '−x' }), () => D({ type: 'setEncoderDir', dir: w.encoder.dir > 0 ? -1 : 1 }), 'btn ghost');
        break;
      case 'probes': {
        const mid = coilAt(w, 'mid');
        if (mid) btn('toMid', t('f23.act.probesTo', { coil: mid.slice(-1) }), () => {
          D({ type: 'connectProbe', probe: 'red', coil: mid, term: 'p' });
          return D({ type: 'connectProbe', probe: 'black', coil: mid, term: 'n' });
        }, 'btn primary');
        if (w.probes.red.coil || w.probes.black.coil) btn('free', t('f23.act.probesOff'), () => {
          D({ type: 'connectProbe', probe: 'red', coil: null, term: 'p' });
          return D({ type: 'connectProbe', probe: 'black', coil: null, term: 'n' });
        }, 'btn ghost');
        break;
      }
      case 'logger': {
        const L = w.logger;
        const rates = w.params.rates;
        const next = rates[(rates.indexOf(L.rateHz) + 1) % rates.length];
        toggle('power', L.on, 'f23.act.loggerOn', 'f23.act.loggerOff', { type: 'loggerPower', on: !L.on });
        btn('rec', t(recordingF23(w) ? 'f23.act.stopRec' : 'f23.act.startRec'), () => D({ type: recordingF23(w) ? 'stopRecording' : 'startRecording' }), 'btn primary');
        btn('zero', t('f23.act.zero'), () => D({ type: 'zeroVoltmeter' }));
        const nr = (L.rangeIdx + 1) % w.params.volt.ranges.length;
        btn('range', t('f23.act.range', { v: w.params.volt.ranges[nr] }), () => D({ type: 'setRange', idx: nr }));
        btn('rate', t('f23.act.rate', { hz: next }), () => D({ type: 'setRate', hz: next }));
        if (w.runOrder.length && !recordingF23(w)) {
          read('pk+', t('f23.lens.peakMax'), ctl ? () => ctl.readPeak(1) : undefined, { type: 'readPeak', sign: 1, run: lastRun() });
          read('pk-', t('f23.lens.peakMin'), ctl ? () => ctl.readPeak(-1) : undefined, { type: 'readPeak', sign: -1, run: lastRun() });
          read('a1', t('f23.lens.area', { n: 1 }), ctl ? () => ctl.readArea(1) : undefined, { type: 'readArea', lobe: 1, run: lastRun() });
          read('vc', t('f23.lens.speed_coil'), ctl ? () => ctl.readSpeed('coil') : undefined, { type: 'readSpeed', at: 'coil', run: lastRun() });
        }
        lens('logger01', t('f23.act.screen'));
        eye('logger01');
        break;
      }
      case 'load': {
        const order = ['open', 10, 1, 0] as const;
        const nextL = order[(order.indexOf(w.load.setting as (typeof order)[number]) + 1) % order.length];
        btn('set', t('f23.act.loadSet', { r: nextL === 'open' ? t('f23.desc.loadOpen') : nextL === 0 ? t('f23.desc.loadShort') : `${nextL} Ω` }), () => D({ type: 'setLoad', setting: nextL }), 'btn primary');
        const mid = coilAt(w, 'mid');
        if (w.load.coil) btn('unplug', t('f23.act.unplug'), () => D({ type: 'connectLoad', coil: null }), 'btn ghost');
        else if (mid) btn('plug', t('f23.act.loadTo', { coil: mid.slice(-1) }), () => D({ type: 'connectLoad', coil: mid }));
        eye('load01');
        break;
      }
      case 'ohmmeter':
        btn('null', t('f23.act.nullOhm'), () => D({ type: 'nullOhmmeter' }));
        for (const c of ['coilA', 'coilB', 'coilC'] as CoilId[]) read(`m${c}`, t('f23.act.measure', { coil: c.slice(-1) }), ctl ? () => ctl.measure(c) : undefined, { type: 'measureResistance', coil: c });
        lens('ohm01', t('f23.act.screen'));
        eye('ohm01');
        break;
      case 'rack':
        toggle('keeper', w.magnet.keeper, 'f23.act.keeperOn', 'f23.act.keeperOff', { type: 'setKeeper', on: !w.magnet.keeper });
        break;
    }
    btn('insp', `🔍 ${t('f23.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f23.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f23.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (busy && cartMovingF23(w) && o?.kind !== 'cart') btn('stopAll', `■ ${t('f23.act.stopCart')}`, () => (ctl ? ctl.stopCart() : D({ type: 'dragCart', xCm: w.cart.xCm })), 'btn ghost');

  const desc = id ? describeObjectF23(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f23.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f23.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
