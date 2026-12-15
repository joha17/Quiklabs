import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF18 } from './store';
import { describeObjectF18 } from './describe';
import { HoldButton } from './ui';
import type { F18Command } from '../../simulation/f18-world/commands';
import { recordingF18, vernierF18 } from '../../simulation/f18-world/world';
import type { SlotId, TipAt } from '../../simulation/f18-world/types';
import { eyeTargetFor } from './LensF18';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F18: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (la tensión de a 0,1 V, las escalas del osciloscopio por muescas, el tornillo del
 * carro de a 0,02 mm, la lámina de a 5 %); no es un atajo científico: no hay «medir τ» ni «calcular C».
 */
export function ActionPanelF18() {
  const { t } = useTranslation();
  useF18((s) => s.version);
  const rt = useF18((s) => s.runtime);
  const stage = useF18((s) => s.stage);
  const sel = useF18((s) => s.selected);
  const held = useF18((s) => s.held);
  const dispatch = useF18((s) => s.dispatch);
  const toast = useF18((s) => s.toast);
  const demo = useF18((s) => !!s.demo);
  const setSettings = useF18((s) => s.setSettings);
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
      const k = `f18.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f18.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F18Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f18.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const busy = !!recordingF18(w) || w.scope.armed;
  const get = () => useF18.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F18Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const lastRun = () => {
    const g = get();
    return g.runOrder[g.runOrder.length - 1];
  };
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F18Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
  const slotOf = (pid: string): SlotId | null => (Object.entries(w.slots).find(([, v]) => v === pid)?.[0] as SlotId | undefined) ?? null;

  if (id && o) {
    switch (o.kind) {
      case 'supply': {
        const u = w.supply;
        toggle('power', u.on, 'f18.act.supplyOn', 'f18.act.supplyOff', { type: 'supplyPower', on: !u.on });
        btn('mode', t(u.mode === 'dc' ? 'f18.act.toSquare' : 'f18.act.toDc'), () => D({ type: 'setSupplyMode', mode: u.mode === 'dc' ? 'square' : 'dc' }));
        const setV = (v: number) => (ctl ? ctl.voltTo(v) : D({ type: 'setSupplyV', v: Math.max(0, Math.round(v * 10) / 10) }));
        hold('vUp', `▲ ${t('f18.act.voltUp', { v: fmt(u.setV, 1) })}`, () => void setV(get().supply.setV + 0.1), 120);
        hold('vDown', `▼ ${t('f18.act.voltDown')}`, () => void setV(get().supply.setV - 0.1), 120);
        hold('vUp1', '⏫ +1 V', () => void setV(get().supply.setV + 1), 250);
        hold('vDown1', '⏬ −1 V', () => void setV(get().supply.setV - 1), 250);
        if (u.mode === 'square') {
          const setF = (hz: number) => (ctl ? ctl.freqTo(hz) : D({ type: 'setSupplyFreq', hz: Math.round(hz) }));
          hold('fUp', `▲ ${t('f18.act.freqUp', { hz: u.freqHz })}`, () => void setF(get().supply.freqHz * 1.1 + 1), 200);
          hold('fDown', `▼ ${t('f18.act.freqDown')}`, () => void setF(get().supply.freqHz / 1.1 - 1), 200);
        }
        eye('supply01');
        break;
      }
      case 'switch': {
        const sw = w.sw;
        for (const pos of ['charge', 'open', 'discharge'] as const) if (sw.pos !== pos) btn(`sw${pos}`, t(`f18.act.sw.${pos}`), () => D({ type: 'setSwitch', pos }), pos === 'open' ? 'btn ghost' : 'btn primary');
        add('key', <HoldButton onStart={() => void D({ type: 'dischargeKey', on: true })} onStop={() => void D({ type: 'dischargeKey', on: false })}>{t('f18.act.key')}</HoldButton>);
        break;
      }
      case 'resistor':
      case 'jumper':
      case 'capacitor': {
        const at = slotOf(id);
        const slots: SlotId[] = o.kind === 'capacitor' ? ['c'] : ['rs', 'rp'];
        if (at) btn('remove', t('f18.act.remove'), () => D({ type: 'placePart', id, slot: null }), 'btn ghost');
        else for (const sl of slots) btn(`to${sl}`, t('f18.act.placeIn', { slot: t(`f18.slot.${sl}`) }), () => D({ type: 'placePart', id, slot: sl, reversed: false }), 'btn primary');
        if (o.kind === 'capacitor') {
          if (at === 'c') btn('flip', t('f18.act.flip'), () => D({ type: 'flipCap' }));
          btn('touch', t('f18.act.touch'), () => D({ type: 'touchCap', id }), 'btn ghost');
          if (w.caps[id]?.damaged) btn('replace', t('f18.act.replace'), () => D({ type: 'replacePart', id }));
        }
        break;
      }
      case 'multimeter': {
        const m = w.meter;
        for (const mode of ['off', 'V', 'A', 'ohm'] as const) if (m.mode !== mode) btn(`m${mode}`, t(`f18.act.meter.${mode}`), () => D({ type: 'setMeterMode', mode }), mode === 'off' ? 'btn ghost' : 'btn');
        if (!m.fuseOk) btn('fuse', t('f18.act.fuse'), () => D({ type: 'replaceFuse' }), 'btn primary');
        read('meter', t('f18.act.readMeter'), ctl ? () => ctl.readMeter() : undefined, { type: 'readMeter' });
        lens('dmm01', t('f18.act.display'));
        eye('dmm01');
        break;
      }
      case 'probes':
        for (const at of ['C', 'R', 'series', 'source', 'none'] as const) if (w.meter.probes !== at) btn(`p${at}`, t(`f18.act.probes.${at}`), () => D({ type: 'placeProbes', at }), at === 'none' ? 'btn ghost' : 'btn');
        break;
      case 'scopeProbe': {
        const ch = id === 'ch1p' ? 'ch1' : 'ch2';
        for (const at of ['S', 'N1', 'N2', 'none'] as TipAt[]) if (w.scope[ch].tip !== at) btn(`t${at}`, t('f18.act.tipAt', { at: t(`f18.post.${at}`) }), () => D({ type: 'setTip', ch, at }), at === 'none' ? 'btn ghost' : 'btn');
        break;
      }
      case 'groundClip':
        for (const at of ['GND', 'N2', 'none'] as const) if (w.scope.ground !== at) btn(`g${at}`, t('f18.act.groundAt', { at: t(`f18.post.${at}`) }), () => D({ type: 'setGround', at }), at === 'GND' ? 'btn primary' : 'btn ghost');
        break;
      case 'scope': {
        const sc = w.scope;
        btn('run', t(busy ? 'f18.act.stopScope' : 'f18.act.armScope'), () => (ctl ? ctl.toggleScope() : D({ type: busy ? 'stopScope' : 'armScope' })), 'btn primary');
        const order = ['off', 'rise', 'fall'] as const;
        const nextT = order[(order.indexOf(sc.trigger) + 1) % 3];
        btn('trig', t('f18.act.trigger', { mode: t(`f18.trig.${nextT}`) }), () => D({ type: 'setTrigger', mode: nextT }));
        const step = (list: number[], cur: number, n: number) => {
          const i = list.findIndex((x) => Math.abs(x - cur) <= cur * 1e-6);
          return list[Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i) + n))];
        };
        const P = w.params.scope;
        btn('tUp', `▲ ${t('f18.act.tdivUp', { ms: fmt(sc.tdiv * 1000, sc.tdiv < 1e-3 ? 2 : 0) })}`, () => (ctl ? ctl.tdivStep(1) : D({ type: 'setTdiv', s: step(P.tdivs, sc.tdiv, 1) })));
        btn('tDown', `▼ ${t('f18.act.tdivDown')}`, () => (ctl ? ctl.tdivStep(-1) : D({ type: 'setTdiv', s: step(P.tdivs, sc.tdiv, -1) })));
        for (const ch of ['ch1', 'ch2'] as const) {
          btn(`${ch}Up`, `▲ ${t('f18.act.vdivUp', { ch: ch.toUpperCase(), v: fmt(sc[ch].vdiv, 2) })}`, () => (ctl ? ctl.vdivStep(ch, 1) : D({ type: 'setVdiv', ch, v: step(P.vdivs, sc[ch].vdiv, 1) })));
          btn(`${ch}Down`, `▼ ${t('f18.act.vdivDown', { ch: ch.toUpperCase() })}`, () => (ctl ? ctl.vdivStep(ch, -1) : D({ type: 'setVdiv', ch, v: step(P.vdivs, sc[ch].vdiv, -1) })));
        }
        if (w.runOrder.length && !busy) read('cursor', t('f18.act.readCursor'), ctl ? () => ctl.readCursor() : undefined, { type: 'readCursor', ch: 'ch2', tS: 1, run: lastRun() });
        lens('scope01', t('f18.act.screen'));
        eye('scope01');
        break;
      }
      case 'plates': {
        const P = w.plates;
        toggle('lock', P.locked, 'f18.act.lock', 'f18.act.unlock', { type: 'lockCarriage', on: !P.locked });
        const gap = () => vernierF18(get());
        const setG = (mm: number) => (ctl ? ctl.gapTo(mm) : D({ type: 'setGap', mm: Math.round(mm * 50) / 50 }));
        hold('gUp', `▲ ${t('f18.act.gapUp', { mm: fmt(gap(), 2) })}`, () => void setG(gap() + 0.1), 150);
        hold('gDown', `▼ ${t('f18.act.gapDown')}`, () => void setG(gap() - 0.1), 150);
        hold('gFine+', '+0,02 mm', () => void setG(gap() + 0.02), 200);
        hold('gFine-', '−0,02 mm', () => void setG(gap() - 0.02), 200);
        if (Math.abs(P.tiltDeg) > 0.05) btn('level', t('f18.act.parallel', { deg: fmt(P.tiltDeg, 1) }), () => D({ type: 'setTilt', deg: 0 }), 'btn ghost');
        btn('zeroV', t('f18.act.zeroVernier'), () => D({ type: 'zeroVernier' }));
        read('gap', t('f18.act.readGap'), ctl ? () => ctl.readGap('inner') : undefined, { type: 'readGap', faces: 'inner', viewDeg: 0 });
        btn('ground', t('f18.act.groundPlates'), () => D({ type: 'groundPlates' }), 'btn ghost');
        lens('vernier', t('f18.act.scale'));
        eye('vernier');
        break;
      }
      case 'slab': {
        const setS = (f: number) => (ctl ? ctl.slabTo(f) : D({ type: 'setSlab', f: Math.max(0, Math.min(1, Math.round(f * 100) / 100)) }));
        if (w.plates.slabF < 1) btn('slabIn', t('f18.act.slabIn'), () => setS(1), 'btn primary');
        if (w.plates.slabF > 0) btn('slabOut', t('f18.act.slabOut'), () => setS(0), 'btn ghost');
        hold('sIn', `→ ${t('f18.act.slabMore', { pct: Math.round(w.plates.slabF * 100) })}`, () => void setS(get().plates.slabF + 0.05), 200);
        hold('sOut', `← ${t('f18.act.slabLess')}`, () => void setS(get().plates.slabF - 0.05), 200);
        break;
      }
      case 'feeler':
        toggle('feeler', w.plates.feeler, 'f18.act.feelerIn', 'f18.act.feelerOut', { type: 'placeFeeler', on: !w.plates.feeler });
        break;
      case 'battery':
        toggle('bat', w.plates.battery, 'f18.act.batteryOn', 'f18.act.batteryOff', { type: 'connectBattery', on: !w.plates.battery });
        break;
      case 'electrometer': {
        const E = w.elec;
        toggle('plug', E.connected, 'f18.act.plug', 'f18.act.unplug', { type: 'connectElectrometer', on: !E.connected });
        btn('zeroE', t('f18.act.zeroElec'), () => D({ type: 'zeroElectrometer' }));
        btn('cal', t('f18.act.calibrate'), () => D({ type: 'calibrateElectrometer' }));
        read('q', t('f18.act.readQ'), ctl ? () => ctl.readElectrometer('Q') : undefined, { type: 'readElectrometer', qty: 'Q' });
        read('v', t('f18.act.readV'), ctl ? () => ctl.readElectrometer('V') : undefined, { type: 'readElectrometer', qty: 'V' });
        btn('ground', t('f18.act.groundPlates'), () => D({ type: 'groundPlates' }), 'btn ghost');
        lens('elec01', t('f18.act.display'));
        eye('elec01');
        break;
      }
      case 'refcap':
        toggle('ref', w.elec.refOn, 'f18.act.refOn', 'f18.act.refOff', { type: 'placeRef', on: !w.elec.refOn });
        break;
      case 'board':
        break;
    }
    btn('insp', `🔍 ${t('f18.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f18.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f18.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (busy && o?.kind !== 'scope') btn('stopAll', `■ ${t('f18.act.stopScope')}`, () => D({ type: 'stopScope' }), 'btn ghost');
  if (w.supply.on && o?.kind !== 'supply') btn('offAll', `■ ${t('f18.act.supplyOff')}`, () => D({ type: 'supplyPower', on: false }), 'btn ghost');

  const desc = id ? describeObjectF18(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f18.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f18.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
