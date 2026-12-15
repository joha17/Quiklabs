import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF25 } from './store';
import { describeObjectF25 } from './describe';
import { HoldButton } from './ui';
import type { F25Command } from '../../simulation/f25-world/commands';
import { recordingF25 } from '../../simulation/f25-world/world';
import type { DiffAt, ProbeAt, SlotId } from '../../simulation/f25-world/types';
import { eyeTargetFor } from './LensF25';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F25: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (la tensión de a 0,1 V, las escalas del osciloscopio por muescas, cada módulo en su
 * zócalo y en el sentido elegido); no es un atajo científico: no hay «medir τ» ni «calcular L».
 */
export function ActionPanelF25() {
  const { t } = useTranslation();
  useF25((s) => s.version);
  const rt = useF25((s) => s.runtime);
  const stage = useF25((s) => s.stage);
  const sel = useF25((s) => s.selected);
  const held = useF25((s) => s.held);
  const dispatch = useF25((s) => s.dispatch);
  const toast = useF25((s) => s.toast);
  const demo = useF25((s) => !!s.demo);
  const setSettings = useF25((s) => s.setSettings);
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
      const k = `f25.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f25.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F25Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f25.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const busy = !!recordingF25(w) || w.scope.armed;
  const get = () => useF25.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F25Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const lastRun = () => {
    const g = get();
    return g.runOrder[g.runOrder.length - 1];
  };
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F25Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
  const slotOf = (pid: string): SlotId | null => (Object.entries(w.slots).find(([, v]) => v === pid)?.[0] as SlotId | undefined) ?? null;

  if (id && o) {
    switch (o.kind) {
      case 'supply': {
        const u = w.supply;
        toggle('power', u.on, 'f25.act.supplyOn', 'f25.act.supplyOff', { type: 'supplyPower', on: !u.on });
        btn('mode', t(u.mode === 'dc' ? 'f25.act.toSquare' : 'f25.act.toDc'), () => D({ type: 'setSupplyMode', mode: u.mode === 'dc' ? 'square' : 'dc' }));
        const setV = (v: number) => (ctl ? ctl.voltTo(v) : D({ type: 'setSupplyV', v: Math.max(0, Math.round(v * 10) / 10) }));
        hold('vUp', `▲ ${t('f25.act.voltUp', { v: fmt(u.setV, 1) })}`, () => void setV(get().supply.setV + 0.1), 120);
        hold('vDown', `▼ ${t('f25.act.voltDown')}`, () => void setV(get().supply.setV - 0.1), 120);
        hold('vUp1', '⏫ +1 V', () => void setV(get().supply.setV + 1), 250);
        hold('vDown1', '⏬ −1 V', () => void setV(get().supply.setV - 1), 250);
        if (u.mode === 'square') {
          const setF = (hz: number) => (ctl ? ctl.freqTo(hz) : D({ type: 'setSupplyFreq', hz: Math.round(hz) }));
          hold('fUp', `▲ ${t('f25.act.freqUp', { hz: u.freqHz })}`, () => void setF(get().supply.freqHz * 1.1 + 1), 200);
          hold('fDown', `▼ ${t('f25.act.freqDown')}`, () => void setF(get().supply.freqHz / 1.1 - 1), 200);
        }
        eye('supply01');
        break;
      }
      case 'switch': {
        const sw = w.sw;
        for (const pos of ['charge', 'open', 'discharge'] as const) if (sw.pos !== pos) btn(`sw${pos}`, t(`f25.act.sw.${pos}`), () => D({ type: 'setSwitch', pos }), pos === 'open' ? 'btn ghost' : 'btn primary');
        break;
      }
      case 'resistor':
      case 'jumper':
      case 'inductor':
      case 'diode':
      case 'sensor': {
        const at = slotOf(id);
        const flips = o.kind === 'diode' || o.kind === 'sensor';
        if (at) btn('remove', t('f25.act.remove'), () => D({ type: 'placePart', id, slot: null }), 'btn ghost');
        else {
          for (const sl of ['sense', 'rs', 'l', 'd'] as SlotId[]) {
            if (w.slots[sl]) continue;
            btn(`to${sl}`, t('f25.act.placeIn', { slot: t(`f25.slot.${sl}`) }), () => D({ type: 'placePart', id, slot: sl, reversed: false }), 'btn primary');
            if (flips) btn(`to${sl}r`, t('f25.act.placeInRev', { slot: t(`f25.slot.${sl}`) }), () => D({ type: 'placePart', id, slot: sl, reversed: true }), 'btn ghost');
          }
        }
        if (o.kind === 'inductor' && at) btn('touch', t('f25.act.touch'), () => D({ type: 'touchTerminal', target: 'L' }), 'btn ghost');
        if (o.kind === 'resistor' && at) btn('touch', t('f25.act.touch'), () => D({ type: 'touchTerminal', target: 'R' }), 'btn ghost');
        break;
      }
      case 'multimeter': {
        const m = w.meter;
        for (const mode of ['off', 'V', 'A', 'ohm'] as const) if (m.mode !== mode) btn(`m${mode}`, t(`f25.act.meter.${mode}`), () => D({ type: 'setMeterMode', mode }), mode === 'off' ? 'btn ghost' : 'btn');
        if (!m.fuseOk) btn('fuse', t('f25.act.fuse'), () => D({ type: 'replaceFuse' }), 'btn primary');
        read('meter', t('f25.act.readMeter'), ctl ? () => ctl.readMeter() : undefined, { type: 'readMeter' });
        lens('dmm01', t('f25.act.display'));
        eye('dmm01');
        break;
      }
      case 'probes':
        for (const at of ['L', 'R', 'series', 'source', 'none'] as ProbeAt[]) if (w.meter.probes !== at) btn(`p${at}`, t(`f25.act.probes.${at}`), () => D({ type: 'placeProbes', at }), at === 'none' ? 'btn ghost' : 'btn');
        break;
      case 'diffProbe': {
        const c1 = w.scope.ch1;
        for (const at of ['L', 'R', 'S', 'none'] as DiffAt[]) if (c1.at !== at) btn(`d${at}`, t(`f25.act.diff.${at}`), () => D({ type: 'setDiff', at, reversed: c1.reversed }), at === 'none' ? 'btn ghost' : 'btn');
        if (c1.at !== 'none') btn('dRev', t('f25.act.diffSwap'), () => D({ type: 'setDiff', at: c1.at, reversed: !c1.reversed }), 'btn ghost');
        break;
      }
      case 'currentLead':
        toggle('plug', w.scope.ch2.plugged, 'f25.act.plug', 'f25.act.unplug', { type: 'plugCurrent', on: !w.scope.ch2.plugged });
        break;
      case 'scope': {
        const sc = w.scope;
        toggle('power', sc.on, 'f25.act.scopeOn', 'f25.act.scopeOff', { type: 'scopePower', on: !sc.on });
        btn('run', t(busy ? 'f25.act.stopScope' : 'f25.act.armScope'), () => (ctl ? ctl.toggleScope() : D({ type: busy ? 'stopScope' : 'armScope' })), 'btn primary');
        const order = ['off', 'rise', 'fall'] as const;
        const nextT = order[(order.indexOf(sc.trigger) + 1) % 3];
        btn('trig', t('f25.act.trigger', { mode: t(`f25.trig.${nextT}`) }), () => D({ type: 'setTrigger', mode: nextT }));
        const step = (list: number[], cur: number, n: number) => {
          const i = list.findIndex((x) => Math.abs(x - cur) <= cur * 1e-6);
          return list[Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i) + n))];
        };
        const P = w.params.scope;
        btn('tUp', `▲ ${t('f25.act.tdivUp', { ms: fmt(sc.tdiv * 1000, sc.tdiv < 1e-3 ? 2 : 0) })}`, () => (ctl ? ctl.tdivStep(1) : D({ type: 'setTdiv', s: step(P.tdivs, sc.tdiv, 1) })));
        btn('tDown', `▼ ${t('f25.act.tdivDown')}`, () => (ctl ? ctl.tdivStep(-1) : D({ type: 'setTdiv', s: step(P.tdivs, sc.tdiv, -1) })));
        btn('vUp', `▲ ${t('f25.act.vdivUp', { v: fmt(sc.ch1.vdiv, 1) })}`, () => (ctl ? ctl.vdivStep(1) : D({ type: 'setVdiv', v: step(P.vdivs, sc.ch1.vdiv, 1) })));
        btn('vDown', `▼ ${t('f25.act.vdivDown')}`, () => (ctl ? ctl.vdivStep(-1) : D({ type: 'setVdiv', v: step(P.vdivs, sc.ch1.vdiv, -1) })));
        btn('aUp', `▲ ${t('f25.act.adivUp', { a: fmt(sc.ch2.adiv, 1) })}`, () => (ctl ? ctl.adivStep(1) : D({ type: 'setAdiv', a: step(P.adivs, sc.ch2.adiv, 1) })));
        btn('aDown', `▼ ${t('f25.act.adivDown')}`, () => (ctl ? ctl.adivStep(-1) : D({ type: 'setAdiv', a: step(P.adivs, sc.ch2.adiv, -1) })));
        btn('zero', t('f25.act.zeroProbe'), () => D({ type: 'zeroProbe' }));
        btn('cal', t('f25.act.calibrateProbe'), () => D({ type: 'calibrateProbe' }));
        if (w.runOrder.length && !busy) read('cursor', t('f25.act.readCursor'), ctl ? () => ctl.readCursor() : undefined, { type: 'readCursor', ch: 'ch2', tS: 0.05, run: lastRun() });
        lens('scope01', t('f25.act.screen'));
        eye('scope01');
        break;
      }
      case 'board':
        btn('touchS', t('f25.act.touchS'), () => D({ type: 'touchTerminal', target: 'S' }), 'btn ghost');
        break;
    }
    btn('insp', `🔍 ${t('f25.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f25.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f25.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (busy && o?.kind !== 'scope') btn('stopAll', `■ ${t('f25.act.stopScope')}`, () => D({ type: 'stopScope' }), 'btn ghost');
  if (w.supply.on && o?.kind !== 'supply') btn('offAll', `■ ${t('f25.act.supplyOff')}`, () => D({ type: 'supplyPower', on: false }), 'btn ghost');

  const desc = id ? describeObjectF25(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f25.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f25.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
