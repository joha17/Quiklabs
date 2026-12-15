import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF16 } from './store';
import { describeObjectF16 } from './describe';
import { HoldButton } from './ui';
import type { F16Command } from '../../simulation/f16-world/commands';
import type { BarId, BlockId, ProbeId, TcId } from '../../simulation/f16-world/types';
import { recordingF16 } from '../../simulation/f16-world/world';
import { eyeTargetFor } from './LensF16';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F16: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (la consigna de a 0,5 °C, la probeta de a 5 mL, los termopares de a 0,5 cm); no es
 * un atajo científico: no hay «medir c» ni «esperar el equilibrio».
 */
export function ActionPanelF16() {
  const { t } = useTranslation();
  useF16((s) => s.version);
  const rt = useF16((s) => s.runtime);
  const stage = useF16((s) => s.stage);
  const sel = useF16((s) => s.selected);
  const held = useF16((s) => s.held);
  const dispatch = useF16((s) => s.dispatch);
  const toast = useF16((s) => s.toast);
  const demo = useF16((s) => !!s.demo);
  const setSettings = useF16((s) => s.setSettings);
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
      const k = `f16.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f16.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F16Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f16.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const get = () => useF16.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F16Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F16Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
  const lastRun = () => {
    const g = get();
    return g.runOrder[g.runOrder.length - 1];
  };

  if (id && o) {
    switch (o.kind) {
      case 'hotplate':
      case 'bath': {
        toggle('plate', w.bath.on, 'f16.act.plateOn', 'f16.act.plateOff', { type: 'hotplatePower', on: !w.bath.on });
        const setC = (v: number) => (ctl ? ctl.setpointTo(v) : D({ type: 'setBathSetpoint', c: Math.round(v * 2) / 2 }));
        hold('spUp', `▲ ${t('f16.act.setpointUp', { c: fmt(w.bath.setpointC, 1) })}`, () => void setC(get().bath.setpointC + 0.5), 150);
        hold('spDown', `▼ ${t('f16.act.setpointDown')}`, () => void setC(get().bath.setpointC - 0.5), 150);
        if (o.kind === 'bath') read('thermo', t('f16.act.readThermo'), ctl ? () => ctl.readThermometer() : undefined, { type: 'readThermometer', viewDeg: 0 });
        break;
      }
      case 'thermometer':
        read('thermo', t('f16.act.readThermo'), ctl ? () => ctl.readThermometer() : undefined, { type: 'readThermometer', viewDeg: 0 });
        eye('thermo01');
        break;
      case 'probe': {
        const pid = id as ProbeId;
        const pr = w.probes[pid];
        toggle('conn', pr.connected, 'f16.act.plug', 'f16.act.unplug', { type: 'connectProbe', id: pid, on: !pr.connected });
        for (const place of ['ice', 'bath', 'cal', 'rack'] as const) {
          if (pr.place !== place) btn(`to${place}`, t(`f16.act.probeTo.${place}`), () => D({ type: 'placeProbe', id: pid, place }));
        }
        btn('range', t('f16.act.range', { range: t(`f16.range.${pr.range === 'low' ? 'high' : 'low'}`) }), () => D({ type: 'setProbeRange', id: pid, range: pr.range === 'low' ? 'high' : 'low' }), 'btn ghost');
        if (pr.place === 'ice') btn('zero', t('f16.act.zeroProbe'), () => D({ type: 'zeroProbe', id: pid }));
        if (pr.place === 'bath') btn('span', t('f16.act.spanProbe'), () => D({ type: 'spanProbe', id: pid }));
        if (pr.place === 'cal') {
          hold('tipUp', `▲ ${t('f16.act.tipUp', { cm: fmt(pr.tipCm, 1) })}`, () => void D({ type: 'setProbeTip', id: pid, cm: get().probes[pid].tipCm + 0.5 }), 200);
          hold('tipDown', `▼ ${t('f16.act.tipDown')}`, () => void D({ type: 'setProbeTip', id: pid, cm: get().probes[pid].tipCm - 0.5 }), 200);
        }
        read('readP', t('f16.act.readProbe'), ctl ? () => ctl.readProbe(pid) : undefined, { type: 'readProbe', id: pid });
        break;
      }
      case 'meter':
        for (const pid of ['probe1', 'probe2'] as const) {
          toggle(`c${pid}`, w.probes[pid].connected, `f16.act.plug${pid === 'probe1' ? '1' : '2'}`, `f16.act.unplug${pid === 'probe1' ? '1' : '2'}`, { type: 'connectProbe', id: pid, on: !w.probes[pid].connected });
        }
        lens('meter01', t('f16.act.screen'));
        eye('meter01');
        break;
      case 'block': {
        const bid = id as BlockId;
        const b = w.blocks[bid];
        if (b.place !== 'tongs' && b.place !== 'hand') {
          btn('tongs', t('f16.act.grabTongs'), () => D({ type: 'grabBlock', id: bid, tool: 'tongs' }), 'btn primary');
          btn('hand', t('f16.act.grabHand'), () => D({ type: 'grabBlock', id: bid, tool: 'hand' }), 'btn ghost');
        } else {
          for (const place of ['bath', 'cal', 'balance', 'rack'] as const) btn(`put${place}`, t(`f16.act.blockTo.${place}`), () => D({ type: 'placeBlock', id: bid, place, dropCm: 1 }), place === 'cal' ? 'btn primary' : 'btn');
          if (w.cup.place === 'jacket' && !w.cup.lid) btn('drop', t('f16.act.blockDrop'), () => D({ type: 'placeBlock', id: bid, place: 'cal', dropCm: 10 }), 'btn ghost');
        }
        break;
      }
      case 'tongs':
      case 'blockRack':
        break;
      case 'calorimeter':
      case 'cup':
      case 'lid':
      case 'stirrer':
        toggle('lid', w.cup.lid, 'f16.act.lidOn', 'f16.act.lidOff', { type: 'setLid', on: !w.cup.lid });
        btn('stir', t('f16.act.stir'), () => D({ type: 'stir', strokes: 6 }), 'btn primary');
        btn('cup', t(w.cup.place === 'jacket' ? 'f16.act.cupToBalance' : 'f16.act.cupToJacket'), () => D({ type: 'moveCup', to: w.cup.place === 'jacket' ? 'balance' : 'jacket' }));
        btn('empty', t('f16.act.emptyCup'), () => D({ type: 'emptyCup' }), 'btn ghost');
        break;
      case 'balance':
        btn('tare', t('f16.act.tare'), () => D({ type: 'tareBalance' }));
        read('mass', t('f16.act.readMass'), ctl ? () => ctl.readMass() : undefined, { type: 'readMass' });
        eye('balance01');
        break;
      case 'jug':
      case 'cylinder': {
        const ml = ctl?.fillMl ?? 200;
        if (ctl) {
          hold('mlUp', `▲ ${t('f16.act.fillUp', { ml })}`, () => void ctl.fillTo(ctl.fillMl + 5), 150);
          hold('mlDown', `▼ ${t('f16.act.fillDown')}`, () => void ctl.fillTo(ctl.fillMl - 5), 150);
        }
        btn('fill', t('f16.act.fill', { ml }), () => D({ type: 'fillCylinder', ml }), 'btn primary');
        if (w.cylinder.ml > 0) {
          read('vol', t('f16.act.readVol'), ctl ? () => ctl.readCylinder() : undefined, { type: 'readCylinder', viewDeg: 0 });
          btn('pour', t('f16.act.pour'), () => D({ type: 'pourCylinder' }));
        }
        eye('cyl01');
        break;
      }
      case 'waste':
        btn('empty', t('f16.act.emptyCup'), () => D({ type: 'emptyCup' }), 'btn primary');
        break;
      case 'bar': {
        const bar = id as BarId;
        toggle('lock', w.bars[bar].locked, 'f16.act.lock', 'f16.act.unlock', { type: 'lockStand', bar, on: !w.bars[bar].locked });
        if (w.source.bar !== bar) btn('couple', t('f16.act.couple'), () => D({ type: 'coupleSource', bar, end: 'metal' }), 'btn primary');
        btn('coupleH', t('f16.act.coupleHandle'), () => D({ type: 'coupleSource', bar, end: 'plastic' }), 'btn ghost');
        break;
      }
      case 'source':
        toggle('src', w.source.on, 'f16.act.sourceOn', 'f16.act.sourceOff', { type: 'sourcePower', on: !w.source.on });
        if (w.source.bar) btn('park', t('f16.act.decouple'), () => D({ type: 'coupleSource', bar: null }), 'btn ghost');
        else for (const bar of ['barAl', 'barCu'] as const) btn(`c${bar}`, t(`f16.act.coupleTo.${bar}`), () => D({ type: 'coupleSource', bar, end: 'metal' }));
        break;
      case 'tc': {
        const tc = id as TcId;
        const st = w.tcs[tc];
        toggle('conn', st.connected, 'f16.act.plug', 'f16.act.unplug', { type: 'connectTc', id: tc, on: !st.connected });
        for (const bar of ['barAl', 'barCu'] as const) if (st.bar !== bar) btn(`clip${bar}`, t(`f16.act.clipTo.${bar}`), () => D({ type: 'clipTc', id: tc, bar, xCm: st.xCm }));
        if (st.bar) {
          hold('right', `→ ${t('f16.act.tcRight', { cm: fmt(st.xCm, 1) })}`, () => void D({ type: 'moveTc', id: tc, xCm: get().tcs[tc].xCm + 0.5 }), 160);
          hold('left', `← ${t('f16.act.tcLeft')}`, () => void D({ type: 'moveTc', id: tc, xCm: get().tcs[tc].xCm - 0.5 }), 160);
          if (Math.abs(st.tiltDeg) > 0.05) btn('level', t('f16.act.level', { deg: fmt(st.tiltDeg, 1) }), () => D({ type: 'tiltTc', id: tc, deg: 0 }), 'btn ghost');
          read('pos', t('f16.act.readPos'), ctl ? () => ctl.readRuler(tc) : undefined, { type: 'readRuler', target: tc, viewDeg: 0 });
          btn('park', t('f16.act.park'), () => D({ type: 'clipTc', id: tc, bar: null }), 'btn ghost');
          eye(`ruler:${tc}`);
        }
        break;
      }
      case 'ruler':
        for (const tc of ['tc1', 'tc2', 'tc3'] as const) {
          if (w.tcs[tc].bar) read(`pos${tc}`, t('f16.act.readPosOf', { tc: tc.slice(2) }), ctl ? () => ctl.readRuler(tc) : undefined, { type: 'readRuler', target: tc, viewDeg: 0 });
        }
        break;
      case 'logger': {
        const all = w.params.intervals;
        const next = all[(all.indexOf(w.logger.intervalS) + 1) % all.length];
        btn('rec', t(recordingF16(w) ? 'f16.act.stopRec' : 'f16.act.startRec'), () => D({ type: recordingF16(w) ? 'stopRecording' : 'startRecording' }), 'btn primary');
        btn('rate', t('f16.act.interval', { s: next }), () => D({ type: 'setInterval', s: next }));
        btn('zero', t('f16.act.zeroTcs'), () => D({ type: 'zeroTcs' }));
        if (w.runOrder.length && !recordingF16(w)) {
          for (const c of ['tc1', 'tc2', 'tc3'] as const) {
            read(`d${c}`, t('f16.act.readDelay', { ch: c.slice(2) }), ctl ? () => ctl.readDelay(c) : undefined, { type: 'readDelay', channel: c, run: lastRun() });
            read(`T${c}`, t('f16.act.readBarTemp', { ch: c.slice(2) }), ctl ? () => ctl.readBarTemp(c) : undefined, { type: 'readBarTemp', channel: c, run: lastRun() });
          }
        }
        lens('logger01', t('f16.act.screen'));
        eye('logger01');
        break;
      }
    }
    btn('insp', `🔍 ${t('f16.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f16.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f16.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (w.holding && o?.kind !== 'block') btn('rack', `↩ ${t('f16.act.blockTo.rack')}`, () => D({ type: 'placeBlock', id: w.holding!, place: 'rack', dropCm: 1 }), 'btn ghost');

  const desc = id ? describeObjectF16(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f16.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f16.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
