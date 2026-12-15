import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF20 } from './store';
import { describeObjectF20 } from './describe';
import { HoldButton } from './ui';
import type { F20Command } from '../../simulation/f20-world/commands';
import type { MeterMode, SensorId } from '../../simulation/f20-world/types';
import { isHole } from '../../simulation/f20-world/geometry';
import { poweredF20 } from '../../simulation/f20-world/world';
import { eyeTargetFor } from './LensF20';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/** Campo de texto para un agujero («c12», «P1») o la pata de una pieza («ra:a»). */
function HoleField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="hole-field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} type="text" value={value} size={5} autoComplete="off" spellCheck={false} onChange={(e) => onChange(e.target.value.trim())} />
    </label>
  );
}

/**
 * Panel de acciones de F20: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (cada pata en un agujero escrito como «c12», la tensión de a 0,1 V, el límite de a
 * 0,01 A); no es un atajo científico: no hay «medir R_eq» ni «armar el circuito».
 */
export function ActionPanelF20() {
  const { t } = useTranslation();
  useF20((s) => s.version);
  const rt = useF20((s) => s.runtime);
  const stage = useF20((s) => s.stage);
  const sel = useF20((s) => s.selected);
  const held = useF20((s) => s.held);
  const dispatch = useF20((s) => s.dispatch);
  const toast = useF20((s) => s.toast);
  const demo = useF20((s) => !!s.demo);
  const setSettings = useF20((s) => s.setSettings);
  const nudge = useRef<number | null>(null);
  const [holeA, setHoleA] = useState('');
  const [holeB, setHoleB] = useState('');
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
      const k = `f20.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f20.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F20Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f20.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const get = () => useF20.getState().runtime!.world;
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F20Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
  const holeOr = (s: string) => (s === '' ? null : s);
  const fields = (a = true, b = true) => {
    if (a) add('fa', <HoleField id="f20holeA" label={t('f20.act.legA')} value={holeA} onChange={setHoleA} />);
    if (b) add('fb', <HoleField id="f20holeB" label={t('f20.act.legB')} value={holeB} onChange={setHoleB} />);
  };

  if (id && o) {
    const p = w.parts[id];
    switch (o.kind) {
      case 'board':
        toggle('secure', w.board.secured, 'f20.act.secure', 'f20.act.release', { type: 'secureBoard', on: !w.board.secured });
        break;
      case 'resistor':
      case 'jumper':
      case 'switch':
      case 'bulb':
      case 'sensor':
        if (!p) break;
        fields();
        btn('place', t('f20.act.place'), () => D({ type: 'place', id, a: holeOr(holeA), b: holeOr(holeB) }), 'btn primary');
        if (p.a.hole || p.b.hole) btn('remove', t('f20.act.remove'), () => D({ type: 'place', id, a: null, b: null }), 'btn ghost');
        for (const end of ['a', 'b'] as const) {
          if (!p[end].hole) continue;
          btn(`seat${end}`, t(p[end].seated ? 'f20.act.lift' : 'f20.act.seat', { end: end.toUpperCase() }), () => D({ type: 'seat', id, end, on: !p[end].seated }), 'btn ghost');
        }
        if (p.kind === 'switch' && p.a.hole && p.b.hole) btn('sw', t(p.closed ? 'f20.act.swOpen' : 'f20.act.swClose'), () => D({ type: 'toggleSwitch', id }));
        if (p.burnt && !p.a.hole && !p.b.hole) btn('replace', t('f20.act.replace'), () => D({ type: 'replacePart', id }), 'btn primary');
        if (p.kind === 'sensor') {
          const sid = id as SensorId;
          const se = w.sensors[sid];
          btn('zero', t('f20.act.zeroSensor'), () => D({ type: 'zeroSensor', id: sid }));
          btn('cal', t('f20.act.calibrate'), () => D({ type: 'calibrateSensor', id: sid }));
          const rates = w.params.sensor.rates;
          const next = rates[(rates.indexOf(se.rateHz) + 1) % rates.length];
          btn('rate', t('f20.act.rate', { hz: next }), () => D({ type: 'sensorRate', id: sid, hz: next }));
          btn('read', `🔍 ${t('f20.act.readSensor')}`, () => (ctl ? ctl.readSensor(sid) : D({ type: 'readSensor', id: sid })), 'btn primary');
          eye(id);
        }
        break;
      case 'supply': {
        const s = w.supply;
        toggle('power', s.on, 'f20.act.supplyOn', 'f20.act.supplyOff', { type: 'supplyOutput', on: !s.on });
        const setV = (v: number) => (ctl ? ctl.voltTo(v) : D({ type: 'setVoltage', v }));
        const setA = (a: number) => (ctl ? ctl.limitTo(a) : D({ type: 'setLimit', a }));
        hold('vUp', `▲ ${t('f20.act.voltUp', { v: fmt(s.setV, 2) })}`, () => void setV(get().supply.setV + 0.1), 150);
        hold('vDown', `▼ ${t('f20.act.voltDown')}`, () => void setV(get().supply.setV - 0.1), 150);
        hold('vUp1', '⏫ +1 V', () => void setV(get().supply.setV + 1), 220);
        hold('vDown1', '⏬ −1 V', () => void setV(get().supply.setV - 1), 220);
        hold('aUp', `▲ ${t('f20.act.limitUp', { a: fmt(s.limitA, 2) })}`, () => void setA(get().supply.limitA + 0.01), 200);
        hold('aDown', `▼ ${t('f20.act.limitDown')}`, () => void setA(get().supply.limitA - 0.01), 200);
        fields(true, true);
        btn('leads', t('f20.act.leads'), () => {
          const r1 = D({ type: 'supplyLead', which: 'pos', hole: holeOr(holeA) });
          return r1 && r1.ok ? D({ type: 'supplyLead', which: 'neg', hole: holeOr(holeB) }) : r1;
        }, 'btn primary');
        if (s.pos || s.neg) {
          btn('leadsOut', t('f20.act.leadsOut'), () => {
            const r1 = D({ type: 'supplyLead', which: 'pos', hole: null });
            return r1 && r1.ok ? D({ type: 'supplyLead', which: 'neg', hole: null }) : r1;
          }, 'btn ghost');
        }
        btn('readV', `🔍 ${t('f20.act.readSupplyV')}`, () => (ctl ? ctl.readSupply('V') : D({ type: 'readSupply', what: 'V', viewDeg: 0 })), 'btn primary');
        btn('readA', `🔍 ${t('f20.act.readSupplyA')}`, () => (ctl ? ctl.readSupply('A') : D({ type: 'readSupply', what: 'A', viewDeg: 0 })));
        eye('supply01');
        break;
      }
      case 'meter': {
        const m = w.meter;
        for (const mode of ['OFF', 'V', 'A', 'OHM'] as MeterMode[]) {
          btn(`mode${mode}`, t(`f20.meterMode.${mode}`), () => D({ type: 'meterMode', mode }), m.mode === mode ? 'btn primary' : 'btn');
        }
        if (m.mode !== 'OFF') btn('range', t('f20.act.range'), () => ctl?.cycleRange() ?? D({ type: 'meterRange', idx: m.rangeIdx + 1 }));
        if (m.mode === 'OHM') btn('rel', t('f20.act.rel'), () => D({ type: 'meterRel' }));
        add('fa', <HoleField id="f20red" label={t('f20.act.red')} value={holeA} onChange={setHoleA} />);
        add('fb', <HoleField id="f20black" label={t('f20.act.black')} value={holeB} onChange={setHoleB} />);
        const target = (s: string) => (s === '' ? null : isHole(s) ? s : (s as `${string}:a`));
        btn('probes', t('f20.act.probes'), () => {
          const r1 = D({ type: 'probe', which: 'red', at: target(holeA) });
          return r1 && r1.ok ? D({ type: 'probe', which: 'black', at: target(holeB) }) : r1;
        }, 'btn primary');
        if (m.red || m.black) {
          btn('holster', t('f20.act.holster'), () => {
            D({ type: 'probe', which: 'red', at: null });
            return D({ type: 'probe', which: 'black', at: null });
          }, 'btn ghost');
        }
        if (!m.fuseOk) btn('fuse', t('f20.act.fuse'), () => D({ type: 'replaceFuse' }));
        btn('read', `🔍 ${t('f20.act.readMeter')}`, () => (ctl ? ctl.readMeter() : D({ type: 'readMeter' })), 'btn primary');
        btn('lens', `📈 ${t('f20.act.screen')}`, () => setSettings({ lens: 'meter01' }), 'btn ghost');
        eye('meter01');
        break;
      }
    }
    btn('insp', `🔍 ${t('f20.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f20.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f20.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (poweredF20(w) && o?.kind !== 'supply') btn('off', `■ ${t('f20.act.supplyOff')}`, () => D({ type: 'supplyOutput', on: false }), 'btn ghost');

  const desc = id ? describeObjectF20(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f20.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f20.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
