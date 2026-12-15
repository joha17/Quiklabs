import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF26 } from './store';
import { describeObjectF26 } from './describe';
import { HoldButton } from './ui';
import type { F26Command } from '../../simulation/f26-world/commands';
import { recordingF26 } from '../../simulation/f26-world/world';
import type { ClampAt, MeterMode, ProbeAt, SlotId, TipAt } from '../../simulation/f26-world/types';
import { eyeTargetFor } from './LensF26';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F26: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (la tensión de a 0,1 V, las escalas del osciloscopio por muescas, el nivel de disparo
 * de a 0,1 V); no es un atajo científico: no hay «medir f₀» ni «calcular la energía».
 */
export function ActionPanelF26() {
  const { t } = useTranslation();
  useF26((s) => s.version);
  const rt = useF26((s) => s.runtime);
  const stage = useF26((s) => s.stage);
  const sel = useF26((s) => s.selected);
  const held = useF26((s) => s.held);
  const dispatch = useF26((s) => s.dispatch);
  const toast = useF26((s) => s.toast);
  const demo = useF26((s) => !!s.demo);
  const setSettings = useF26((s) => s.setSettings);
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
      const k = `f26.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f26.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F26Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f26.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const busy = !!recordingF26(w) || w.scope.armed;
  const get = () => useF26.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F26Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const lastRun = () => {
    const g = get();
    return g.runOrder[g.runOrder.length - 1];
  };
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F26Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
  const slotOf = (pid: string): SlotId | null => (Object.entries(w.slots).find(([, v]) => v === pid)?.[0] as SlotId | undefined) ?? null;

  if (id && o) {
    switch (o.kind) {
      case 'supply': {
        const u = w.supply;
        toggle('power', u.on, 'f26.act.supplyOn', 'f26.act.supplyOff', { type: 'supplyPower', on: !u.on });
        const setV = (v: number) => (ctl ? ctl.voltTo(v) : D({ type: 'setSupplyV', v: Math.max(0, Math.round(v * 10) / 10) }));
        hold('vUp', `▲ ${t('f26.act.voltUp', { v: fmt(u.setV, 1) })}`, () => void setV(get().supply.setV + 0.1), 120);
        hold('vDown', `▼ ${t('f26.act.voltDown')}`, () => void setV(get().supply.setV - 0.1), 120);
        hold('vUp1', '⏫ +1 V', () => void setV(get().supply.setV + 1), 250);
        hold('vDown1', '⏬ −1 V', () => void setV(get().supply.setV - 1), 250);
        eye('supply01');
        break;
      }
      case 'switch': {
        const sw = w.sw;
        toggle('s1', sw.s1, 'f26.act.s1On', 'f26.act.s1Off', { type: 'setS1', on: !sw.s1 });
        toggle('s2', sw.s2, 'f26.act.s2On', 'f26.act.s2Off', { type: 'setS2', on: !sw.s2 });
        add('key', <HoldButton onStart={() => void D({ type: 'dischargeKey', on: true })} onStop={() => void D({ type: 'dischargeKey', on: false })}>{t('f26.act.key')}</HoldButton>);
        break;
      }
      case 'board':
        toggle('clips', w.clips, 'f26.act.clipsOn', 'f26.act.clipsOff', { type: 'setClips', on: !w.clips });
        toggle('screws', w.screws, 'f26.act.screwsOn', 'f26.act.screwsOff', { type: 'setScrews', on: !w.screws });
        break;
      case 'capacitor':
      case 'inductor': {
        const at = slotOf(id);
        const slots: SlotId[] = o.kind === 'capacitor' ? ['c', 'cp'] : ['l'];
        if (at) btn('remove', t('f26.act.remove'), () => D({ type: 'placePart', id, slot: null }), 'btn ghost');
        else for (const sl of slots) btn(`to${sl}`, t('f26.act.placeIn', { slot: t(`f26.slot.${sl}`) }), () => D({ type: 'placePart', id, slot: sl, reversed: false }), sl === 'cp' ? 'btn' : 'btn primary');
        if (at === 'c') toggle('clips', w.clips, 'f26.act.clipsOn', 'f26.act.clipsOff', { type: 'setClips', on: !w.clips });
        if (at === 'l') toggle('screws', w.screws, 'f26.act.screwsOn', 'f26.act.screwsOff', { type: 'setScrews', on: !w.screws });
        if (o.kind === 'capacitor') {
          if (at === 'c' && w.caps[id]?.polarized) btn('flip', t('f26.act.flip'), () => D({ type: 'flipCap' }));
          btn('touch', t('f26.act.touch'), () => D({ type: 'touchCap', id }), 'btn ghost');
        }
        if (w.caps[id]?.damaged || w.inds[id]?.damaged) btn('replace', t('f26.act.replace'), () => D({ type: 'replacePart', id }));
        break;
      }
      case 'multimeter': {
        const m = w.meter;
        for (const mode of ['off', 'V', 'ohm', 'C', 'L'] as MeterMode[]) if (m.mode !== mode) btn(`m${mode}`, t(`f26.act.meter.${mode}`), () => D({ type: 'setMeterMode', mode }), mode === 'off' ? 'btn ghost' : 'btn');
        btn('rel', t('f26.act.rel'), () => D({ type: 'nullMeter' }));
        read('meter', t('f26.act.readMeter'), ctl ? () => ctl.readMeter() : undefined, { type: 'readMeter' });
        lens('dmm01', t('f26.act.display'));
        eye('dmm01');
        break;
      }
      case 'probes':
        for (const at of ['C', 'L', 'S', 'short', 'none'] as ProbeAt[]) if (w.meter.probes !== at) btn(`p${at}`, t(`f26.act.probes.${at}`), () => D({ type: 'placeProbes', at }), at === 'none' ? 'btn ghost' : 'btn');
        break;
      case 'scopeProbe':
        for (const at of ['C', 'K', 'S', 'AUX', 'none'] as TipAt[]) if (w.scope.ch1.tip !== at) btn(`t${at}`, t('f26.act.tipAt', { at: t(`f26.post.${at}`) }), () => D({ type: 'setTip', at }), at === 'none' ? 'btn ghost' : 'btn');
        break;
      case 'groundClip':
        for (const at of ['GND', 'none'] as const) if (w.scope.ground !== at) btn(`g${at}`, t('f26.act.groundAt', { at: t(`f26.post.${at}`) }), () => D({ type: 'setGround', at }), at === 'GND' ? 'btn primary' : 'btn ghost');
        break;
      case 'clamp': {
        for (const at of ['L', 'S', 'none'] as ClampAt[]) if (w.clamp.at !== at) btn(`c${at}`, t('f26.act.clampAt', { at: t(`f26.clampAt.${at}`) }), () => D({ type: 'placeClamp', at }), at === 'none' ? 'btn ghost' : 'btn');
        btn('cflip', t('f26.act.clampFlip', { dir: w.clamp.dir === 1 ? '→' : '←' }), () => D({ type: 'flipClamp' }));
        btn('czero', t('f26.act.clampZero'), () => D({ type: 'zeroClamp' }));
        break;
      }
      case 'scope': {
        const sc = w.scope;
        toggle('spower', sc.on, 'f26.act.scopeOn', 'f26.act.scopeOff', { type: 'scopePower', on: !sc.on });
        btn('run', t(busy ? 'f26.act.stopScope' : 'f26.act.armScope'), () => (ctl ? ctl.toggleScope() : D({ type: busy ? 'stopScope' : 'armScope' })), 'btn primary');
        const order = ['off', 'rise', 'fall'] as const;
        const nextT = order[(order.indexOf(sc.trigger) + 1) % 3];
        btn('trig', t('f26.act.trigger', { mode: t(`f26.trig.${nextT}`) }), () => D({ type: 'setTrigger', mode: nextT }));
        const setL = (v: number) => (ctl ? ctl.levelTo(v) : D({ type: 'setTrigLevel', v: Math.round(v * 10) / 10 }));
        hold('lUp', `▲ ${t('f26.act.levelUp', { v: fmt(sc.trigLevel, 1) })}`, () => void setL(get().scope.trigLevel + 0.1), 150);
        hold('lDown', `▼ ${t('f26.act.levelDown')}`, () => void setL(get().scope.trigLevel - 0.1), 150);
        const step = (list: number[], cur: number, n: number) => {
          const i = list.findIndex((x) => Math.abs(x - cur) <= cur * 1e-6);
          return list[Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i) + n))];
        };
        const P = w.params.scope;
        btn('tUp', `▲ ${t('f26.act.tdivUp', { ms: fmt(sc.tdiv * 1000, sc.tdiv < 1e-2 ? 1 : 0) })}`, () => (ctl ? ctl.tdivStep(1) : D({ type: 'setTdiv', s: step(P.tdivs, sc.tdiv, 1) })));
        btn('tDown', `▼ ${t('f26.act.tdivDown')}`, () => (ctl ? ctl.tdivStep(-1) : D({ type: 'setTdiv', s: step(P.tdivs, sc.tdiv, -1) })));
        for (const ch of ['ch1', 'ch2'] as const) {
          const cur = ch === 'ch1' ? sc.ch1.vdiv : sc.ch2.vdiv;
          const list = ch === 'ch1' ? P.vdivs : P.vdivs2;
          btn(`${ch}Up`, `▲ ${t('f26.act.vdivUp', { ch: ch.toUpperCase(), v: fmt(cur, cur < 0.1 ? 2 : 1) })}`, () => (ctl ? ctl.vdivStep(ch, 1) : D({ type: 'setVdiv', ch, v: step(list, cur, 1) })));
          btn(`${ch}Down`, `▼ ${t('f26.act.vdivDown', { ch: ch.toUpperCase() })}`, () => (ctl ? ctl.vdivStep(ch, -1) : D({ type: 'setVdiv', ch, v: step(list, cur, -1) })));
        }
        if (w.runOrder.length && !busy) {
          read('period', t('f26.act.readPeriod'), ctl ? () => ctl.readPeriod('ch1', 3) : undefined, { type: 'readPeriod', ch: 'ch1', cycles: 3, run: lastRun() });
          read('peak', t('f26.act.readPeak'), ctl ? () => ctl.readPeak('ch1', 1) : undefined, { type: 'readPeak', ch: 'ch1', n: 1, run: lastRun() });
        }
        lens('scope01', t('f26.act.screen'));
        lens('energy', t('f26.act.phase'));
        eye('scope01');
        break;
      }
    }
    btn('insp', `🔍 ${t('f26.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f26.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f26.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (busy && o?.kind !== 'scope') btn('stopAll', `■ ${t('f26.act.stopScope')}`, () => D({ type: 'stopScope' }), 'btn ghost');
  if (w.supply.on && o?.kind !== 'supply') btn('offAll', `■ ${t('f26.act.supplyOff')}`, () => D({ type: 'supplyPower', on: false }), 'btn ghost');

  const desc = id ? describeObjectF26(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f26.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f26.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
