import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF17 } from './store';
import { describeObjectF17 } from './describe';
import { HoldButton } from './ui';
import type { F17Command } from '../../simulation/f17-world/commands';
import type { ChargeId, ElectrodeId, SourceId, Terminal } from '../../simulation/f17-world/types';
import { energizedF17 } from '../../simulation/f17-world/world';
import { eyeTargetFor } from './LensF17';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

const CHARGE_OF: Record<string, ChargeId> = { sphereA: 'A', sphereB: 'B', c1: 'c1', c2: 'c2', c3: 'c3', probe01: 'probe' };
const NEXT_LEAD: Record<string, Terminal | null> = { null: '+', '+': '-', '-': null };
const NEXT_COM: Record<string, ElectrodeId | null> = { null: 'elecL', elecL: 'elecR', elecR: null };

/**
 * Panel de acciones de F17: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (el carro de a 0,1 cm, las piezas del tablero y del papel de a 0,5 cm, la carga de a
 * 0,5 nC, la tensión de a 0,1 V); no es un atajo científico: no hay «medir ke» ni «trazar la equipotencial».
 */
export function ActionPanelF17() {
  const { t } = useTranslation();
  useF17((s) => s.version);
  const rt = useF17((s) => s.runtime);
  const stage = useF17((s) => s.stage);
  const sel = useF17((s) => s.selected);
  const held = useF17((s) => s.held);
  const dispatch = useF17((s) => s.dispatch);
  const toast = useF17((s) => s.toast);
  const demo = useF17((s) => !!s.demo);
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
      const k = `f17.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f17.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F17Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f17.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const busy = energizedF17(w);
  const get = () => useF17.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F17Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  if (id && o) {
    const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F17Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
    const q = CHARGE_OF[id];
    // Varillas: tocar un conductor con la varilla de carga o con la de tierra (lo mismo que soltarla sobre él).
    if (q) {
      btn('charge', t('f17.act.chargeIt', { nc: fmt(w.gen.setNc, 1) }), () => D({ type: 'chargeSphere', target: q }), 'btn primary');
      btn('ground', t('f17.act.groundIt'), () => D({ type: 'groundSphere', target: q }), 'btn ghost');
    }
    switch (o.kind) {
      case 'generator': {
        const setQ = (v: number) => (ctl ? ctl.chargeTo(v) : D({ type: 'setCharge', nc: Math.round(v * 10) / 10 }));
        hold('qUp', `▲ ${t('f17.act.chargeUp', { nc: fmt(w.gen.setNc, 1) })}`, () => void setQ(get().gen.setNc + 0.5), 150);
        hold('qDown', `▼ ${t('f17.act.chargeDown')}`, () => void setQ(get().gen.setNc - 0.5), 150);
        btn('qSign', t('f17.act.chargeSign'), () => setQ(-get().gen.setNc));
        eye('gen01');
        break;
      }
      case 'forceSensor': {
        const f = w.force;
        toggle('conn', f.connected, 'f17.act.plug', 'f17.act.unplug', { type: 'connectForce', on: !f.connected });
        toggle('lock', f.secured, 'f17.act.secure', 'f17.act.release', { type: 'secureSensor', on: !f.secured });
        btn('zero', t('f17.act.zeroForce'), () => D({ type: 'zeroForce' }));
        btn('cal', t('f17.act.calibrate'), () => D({ type: 'calibrateForce' }));
        const nr = (f.rangeIdx + 1) % w.params.force.ranges.length;
        btn('range', t('f17.act.range', { mn: fmt(w.params.force.ranges[nr] * 1000, 1) }), () => D({ type: 'setForceRange', idx: nr }));
        const rates = w.params.force.rates;
        const nx = rates[(rates.indexOf(f.rateHz) + 1) % rates.length];
        btn('rate', t('f17.act.rate', { hz: nx }), () => D({ type: 'setForceRate', hz: nx }));
        if (Math.abs(f.tiltDeg) > 0.05) btn('level', t('f17.act.level', { deg: fmt(f.tiltDeg, 1) }), () => D({ type: 'tiltForce', deg: 0 }), 'btn ghost');
        else btn('tilt', t('f17.act.tilt'), () => D({ type: 'tiltForce', deg: 5 }), 'btn ghost');
        read('force', t('f17.act.readForce'), ctl ? () => ctl.readForce() : undefined, { type: 'readForce' });
        eye('force01');
        break;
      }
      case 'carriage': {
        const mv = (d: number) => void D({ type: 'moveCarriage', rCm: Math.round((get().coulomb.railCm + d) * 10) / 10 });
        hold('fwd', `← ${t('f17.act.closer', { cm: fmt(w.coulomb.railCm, 1) })}`, () => mv(-0.1), 120);
        hold('back', `→ ${t('f17.act.farther')}`, () => mv(0.1), 120);
        hold('fwd1', '⏪ −1 cm', () => mv(-1), 250);
        hold('back1', '⏩ +1 cm', () => mv(1), 250);
        read('pos', t('f17.act.readRuler'), ctl ? () => ctl.readRuler() : undefined, { type: 'readRuler', viewDeg: 0 });
        eye('ruler01');
        break;
      }
      case 'ruler':
        read('pos', t('f17.act.readRuler'), ctl ? () => ctl.readRuler() : undefined, { type: 'readRuler', viewDeg: 0 });
        eye('ruler01');
        break;
      case 'caliper':
        read('gap', t('f17.act.readGap'), undefined, { type: 'readGap' });
        break;
      case 'shield':
        toggle('shield', w.coulomb.shieldIn, 'f17.act.shieldIn', 'f17.act.shieldOut', { type: 'placeShield', on: !w.coulomb.shieldIn });
        break;
      case 'calMass':
        toggle('mass', w.coulomb.calIn, 'f17.act.massOn', 'f17.act.massOff', { type: 'placeCalMass', on: !w.coulomb.calIn });
        break;
      case 'bead': {
        const sid = id as SourceId;
        const src = w.board.sources[sid];
        toggle('place', src.on, 'f17.act.sourceOn', 'f17.act.sourceOff', { type: 'placeSource', id: sid, on: !src.on });
        if (src.on) {
          const mv = (dx: number, dy: number) => void D({ type: 'moveSource', id: sid, gx: get().board.sources[sid].gx + dx, gy: get().board.sources[sid].gy + dy });
          hold('l', `← ${t('f17.act.at', { x: fmt(src.gx, 1), y: fmt(src.gy, 1) })}`, () => mv(-0.5, 0), 200);
          hold('r', '→', () => mv(0.5, 0), 200);
          hold('u', '↑', () => mv(0, 0.5), 200);
          hold('d', '↓', () => mv(0, -0.5), 200);
        }
        break;
      }
      case 'probe': {
        const pb = w.board.probe;
        const mv = (dx: number, dy: number) => void D({ type: 'moveProbe', gx: get().board.probe.gx + dx, gy: get().board.probe.gy + dy });
        hold('l', `← ${t('f17.act.at', { x: fmt(pb.gx, 1), y: fmt(pb.gy, 1) })}`, () => mv(-0.5, 0), 200);
        hold('r', '→', () => mv(0.5, 0), 200);
        hold('u', '↑', () => mv(0, 0.5), 200);
        hold('d', '↓', () => mv(0, -0.5), 200);
        break;
      }
      case 'vprobe': {
        const vp = w.board.vprobe;
        const mv = (dx: number, dy: number) => void D({ type: 'moveVProbe', gx: get().board.vprobe.gx + dx, gy: get().board.vprobe.gy + dy });
        hold('l', `← ${t('f17.act.at', { x: fmt(vp.gx, 1), y: fmt(vp.gy, 1) })}`, () => mv(-0.5, 0), 200);
        hold('r', '→', () => mv(0.5, 0), 200);
        hold('u', '↑', () => mv(0, 0.5), 200);
        hold('d', '↓', () => mv(0, -0.5), 200);
        break;
      }
      case 'probeMeter': {
        const ps = w.probeSensor;
        toggle('conn', ps.connected, 'f17.act.plug', 'f17.act.unplug', { type: 'connectProbe', on: !ps.connected });
        btn('zero', t('f17.act.zeroProbe'), () => D({ type: 'zeroProbe' }));
        read('fx', t('f17.act.readFx'), ctl ? () => ctl.readProbe('x') : undefined, { type: 'readProbe', axis: 'x' });
        read('fy', t('f17.act.readFy'), ctl ? () => ctl.readProbe('y') : undefined, { type: 'readProbe', axis: 'y' });
        eye('probemeter01');
        break;
      }
      case 'electrometer':
        toggle('gnd', w.electrometer.grounded, 'f17.act.groundOn', 'f17.act.groundOff', { type: 'groundElectrometer', on: !w.electrometer.grounded });
        read('v', t('f17.act.readPotential'), ctl ? () => ctl.readPotential() : undefined, { type: 'readPotential' });
        eye('electrometer01');
        break;
      case 'electrode': {
        const eid = id as ElectrodeId;
        const e = w.paper.elec[eid];
        const lead = w.supply.wires[eid];
        btn('lead', t('f17.act.lead', { to: t(`f17.lead.${String(NEXT_LEAD[String(lead)])}`) }), () => D({ type: 'connectLead', id: eid, to: NEXT_LEAD[String(lead)] }));
        const mv = (dx: number, dy: number) => void D({ type: 'moveElectrode', id: eid, px: get().paper.elec[eid].px + dx, py: get().paper.elec[eid].py + dy });
        hold('l', `← ${t('f17.act.at', { x: fmt(e.px, 1), y: fmt(e.py, 1) })}`, () => mv(-0.5, 0), 200);
        hold('r', '→', () => mv(0.5, 0), 200);
        hold('u', '↑', () => mv(0, 0.5), 200);
        hold('d', '↓', () => mv(0, -0.5), 200);
        break;
      }
      case 'tip': {
        const tp = w.tip;
        toggle('press', tp.pressed, 'f17.act.press', 'f17.act.lift', { type: 'pressTip', on: !tp.pressed });
        const mv = (dx: number, dy: number) => void D({ type: 'moveTip', px: get().tip.px + dx, py: get().tip.py + dy });
        hold('l', `← ${t('f17.act.at', { x: fmt(tp.px, 1), y: fmt(tp.py, 1) })}`, () => mv(-0.5, 0), 200);
        hold('r', '→', () => mv(0.5, 0), 200);
        hold('u', '↑', () => mv(0, 0.5), 200);
        hold('d', '↓', () => mv(0, -0.5), 200);
        read('v', t('f17.act.readVoltage'), ctl ? () => ctl.readVoltage() : undefined, { type: 'readVoltage' });
        break;
      }
      case 'supply': {
        toggle('power', w.supply.on, 'f17.act.supplyOn', 'f17.act.supplyOff', { type: 'supplyPower', on: !w.supply.on });
        const setV = (v: number) => (ctl ? ctl.voltTo(v) : D({ type: 'setVoltage', v: Math.round(v * 100) / 100 }));
        hold('vUp', `▲ ${t('f17.act.voltUp', { v: fmt(w.supply.setV, 2) })}`, () => void setV(get().supply.setV + 0.1), 150);
        hold('vDown', `▼ ${t('f17.act.voltDown')}`, () => void setV(get().supply.setV - 0.1), 150);
        read('sv', t('f17.act.readSupply'), ctl ? () => ctl.readSupply() : undefined, { type: 'readSupply' });
        eye('source01');
        break;
      }
      case 'meter': {
        const m = w.meter;
        btn('mode', t('f17.act.mode', { mode: m.mode === 'V' ? 'A' : 'V' }), () => D({ type: 'setMeterMode', mode: m.mode === 'V' ? 'A' : 'V' }));
        btn('com', t('f17.act.com', { to: t(`f17.com.${String(NEXT_COM[String(m.com)])}`) }), () => D({ type: 'connectCom', to: NEXT_COM[String(m.com)] }));
        btn('zero', t('f17.act.zeroMeter'), () => D({ type: 'zeroMeter' }));
        read('v', t('f17.act.readVoltage'), ctl ? () => ctl.readVoltage() : undefined, { type: 'readVoltage' });
        eye('meter01');
        break;
      }
    }
    btn('insp', `🔍 ${t('f17.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f17.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f17.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (busy && w.supply.on && o?.kind !== 'supply') btn('supplyOff', `■ ${t('f17.act.supplyOff')}`, () => D({ type: 'supplyPower', on: false }), 'btn ghost');
  const desc = id ? describeObjectF17(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f17.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f17.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
