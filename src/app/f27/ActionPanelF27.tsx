import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF27 } from './store';
import { describeObjectF27 } from './describe';
import { HoldButton } from './ui';
import type { F27Command } from '../../simulation/f27-world/commands';
import { recordingF27 } from '../../simulation/f27-world/world';
import type { SlotId, TipAt } from '../../simulation/f27-world/types';
import { eyeTargetFor } from './LensF27';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F27: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (la frecuencia de a 1 %, la amplitud de a 0,1 Vpp, las escalas del osciloscopio por
 * muescas); no es un atajo científico: no hay «buscar la resonancia» ni «calcular Q».
 */
export function ActionPanelF27() {
  const { t } = useTranslation();
  useF27((s) => s.version);
  const rt = useF27((s) => s.runtime);
  const stage = useF27((s) => s.stage);
  const sel = useF27((s) => s.selected);
  const held = useF27((s) => s.held);
  const dispatch = useF27((s) => s.dispatch);
  const toast = useF27((s) => s.toast);
  const demo = useF27((s) => !!s.demo);
  const setSettings = useF27((s) => s.setSettings);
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
      const k = `f27.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f27.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F27Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f27.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const busy = !!recordingF27(w) || w.scope.armed;
  const get = () => useF27.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F27Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const lastRun = () => {
    const g = get();
    return g.runOrder[g.runOrder.length - 1];
  };
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F27Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
  const slotOf = (pid: string): SlotId | null => (Object.entries(w.slots).find(([, v]) => v === pid)?.[0] as SlotId | undefined) ?? null;

  if (id && o) {
    switch (o.kind) {
      case 'generator': {
        const u = w.gen;
        toggle('power', u.on, 'f27.act.genOn', 'f27.act.genOff', { type: 'genPower', on: !u.on });
        btn('mode', t(u.mode === 'sine' ? 'f27.act.toSquare' : 'f27.act.toSine'), () => D({ type: 'setGenMode', mode: u.mode === 'sine' ? 'square' : 'sine' }));
        btn('outz', t(u.outZ === '50' ? 'f27.act.toLowZ' : 'f27.act.to50'), () => D({ type: 'setGenZ', z: u.outZ === '50' ? 'low' : '50' }), 'btn ghost');
        const setF = (hz: number) => (ctl ? ctl.freqTo(hz) : D({ type: 'setGenFreq', hz: Number(hz.toPrecision(4)) }));
        const setA = (v: number) => (ctl ? ctl.ampTo(v) : D({ type: 'setGenAmp', vpp: Math.max(0, Math.round(v * 10) / 10) }));
        hold('fUp', `▲ ${t('f27.act.freqUp', { hz: fmt(u.freq, u.freq >= 1000 ? 0 : 1) })}`, () => void setF(get().gen.freq * 1.01), 150);
        hold('fDown', `▼ ${t('f27.act.freqDown')}`, () => void setF(get().gen.freq / 1.01), 150);
        hold('fUp10', '⏫ ×1,1', () => void setF(get().gen.freq * 1.1), 300);
        hold('fDown10', '⏬ ÷1,1', () => void setF(get().gen.freq / 1.1), 300);
        hold('aUp', `▲ ${t('f27.act.ampUp', { v: fmt(u.vpp, 1) })}`, () => void setA(get().gen.vpp + 0.1), 120);
        hold('aDown', `▼ ${t('f27.act.ampDown')}`, () => void setA(get().gen.vpp - 0.1), 120);
        read('gen', t('f27.act.readGen'), ctl ? () => ctl.readGen() : undefined, { type: 'readGen' });
        eye('gen01');
        break;
      }
      case 'lead':
        for (const row of ['IN', 'S', 'N1', 'N2'] as const) if (w.lead !== row) btn(`row${row}`, t('f27.act.leadAt', { row }), () => D({ type: 'setLead', row }), row === 'IN' ? 'btn primary' : 'btn ghost');
        break;
      case 'key':
        add('key', <HoldButton onStart={() => void D({ type: 'dischargeKey', on: true })} onStop={() => void D({ type: 'dischargeKey', on: false })}>{t('f27.act.key')}</HoldButton>);
        break;
      case 'resistor':
      case 'inductor':
      case 'jumper':
      case 'capacitor': {
        const at = slotOf(id);
        const free = (sl: SlotId) => !w.slots[sl];
        if (at || w.lcr.part === id) btn('remove', t('f27.act.remove'), () => D({ type: 'placePart', id, slot: null, dropCm: 1 }), 'btn ghost');
        else {
          for (const sl of ['in', 's1', 's2', 's3', 'p'] as SlotId[]) if (free(sl)) btn(`to${sl}`, t('f27.act.placeIn', { slot: t(`f27.slot.${sl}`) }), () => D({ type: 'placePart', id, slot: sl, dropCm: 1 }), sl === 'p' ? 'btn ghost' : 'btn primary');
          if (!w.lcr.part) btn('toLcr', t('f27.act.toLcr'), () => D({ type: 'placePart', id, slot: 'lcr', dropCm: 1 }));
        }
        break;
      }
      case 'lcr': {
        btn('zero', t('f27.act.zeroLcr'), () => D({ type: 'zeroLcr' }));
        read('lcr', t('f27.act.readLcr'), ctl ? () => ctl.readLcr() : undefined, { type: 'readLcr' });
        lens('lcr01', t('f27.act.display'));
        eye('lcr01');
        break;
      }
      case 'multimeter': {
        const m = w.meter;
        for (const mode of ['off', 'VAC', 'AAC'] as const) if (m.mode !== mode) btn(`m${mode}`, t(`f27.act.meter.${mode}`), () => D({ type: 'setMeterMode', mode }), mode === 'off' ? 'btn ghost' : 'btn');
        read('meter', t('f27.act.readMeter'), ctl ? () => ctl.readMeter() : undefined, { type: 'readMeter' });
        lens('dmm01', t('f27.act.display'));
        eye('dmm01');
        break;
      }
      case 'leads':
        for (const at of ['in', 's3', 'gen', 'none'] as const) if (w.meter.leads !== at) btn(`p${at}`, t(`f27.act.leads.${at}`), () => D({ type: 'placeLeads', at }), at === 'none' ? 'btn ghost' : 'btn');
        break;
      case 'scopeProbe': {
        const ch = id === 'ch1p' ? 'ch1' : 'ch2';
        for (const at of ['IN', 'S', 'N1', 'N2', 'none'] as TipAt[]) if (w.scope[ch].tip !== at) btn(`t${at}`, t('f27.act.tipAt', { at: t(`f27.post.${at}`) }), () => D({ type: 'setTip', ch, at }), at === 'none' ? 'btn ghost' : 'btn');
        btn('x10', t(w.scope[ch].x10 ? 'f27.act.x1' : 'f27.act.x10'), () => D({ type: 'setProbeX10', ch, on: !w.scope[ch].x10 }), 'btn ghost');
        break;
      }
      case 'groundClip':
        for (const at of ['GND', 'N2', 'N1', 'none'] as const) if (w.scope.ground !== at) btn(`g${at}`, t('f27.act.groundAt', { at: t(`f27.post.${at}`) }), () => D({ type: 'setGround', at }), at === 'GND' ? 'btn primary' : 'btn ghost');
        break;
      case 'scope': {
        const sc = w.scope;
        btn('run', t(busy ? 'f27.act.stopScope' : 'f27.act.armScope'), () => (ctl ? ctl.toggleScope() : D({ type: busy ? 'stopScope' : 'armScope' })), 'btn primary');
        const nextT = sc.trigger === 'rise' ? 'off' : 'rise';
        btn('trig', t('f27.act.trigger', { mode: t(`f27.trig.${nextT}`) }), () => D({ type: 'setTrigger', mode: nextT }));
        btn('inv', t(sc.inv ? 'f27.act.invOff' : 'f27.act.invOn'), () => D({ type: 'setInvert', on: !sc.inv }), 'btn ghost');
        const step = (list: number[], cur: number, n: number) => {
          const i = list.findIndex((x) => Math.abs(x - cur) <= cur * 1e-6);
          return list[Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i) + n))];
        };
        const P = w.params.scope;
        const tTxt = sc.tdiv >= 1e-3 ? `${fmt(sc.tdiv * 1000, sc.tdiv < 1e-2 ? 1 : 0)} ms` : `${fmt(sc.tdiv * 1e6, 0)} µs`;
        btn('tUp', `▲ ${t('f27.act.tdivUp', { t: tTxt })}`, () => (ctl ? ctl.tdivStep(1) : D({ type: 'setTdiv', s: step(P.tdivs, sc.tdiv, 1) })));
        btn('tDown', `▼ ${t('f27.act.tdivDown')}`, () => (ctl ? ctl.tdivStep(-1) : D({ type: 'setTdiv', s: step(P.tdivs, sc.tdiv, -1) })));
        for (const ch of ['ch1', 'ch2'] as const) {
          btn(`${ch}Up`, `▲ ${t('f27.act.vdivUp', { ch: ch.toUpperCase(), v: fmt(sc[ch].vdiv, 2) })}`, () => (ctl ? ctl.vdivStep(ch, 1) : D({ type: 'setVdiv', ch, v: step(P.vdivs, sc[ch].vdiv, 1) })));
          btn(`${ch}Down`, `▼ ${t('f27.act.vdivDown', { ch: ch.toUpperCase() })}`, () => (ctl ? ctl.vdivStep(ch, -1) : D({ type: 'setVdiv', ch, v: step(P.vdivs, sc[ch].vdiv, -1) })));
        }
        if (w.runOrder.length && !busy) {
          for (const [ch, q] of [['ch1', 'vpp'], ['ch2', 'vpp'], ['ch1', 'freq'], ['ch2', 'phase']] as const) {
            read(`m${ch}${q}`, t(`f27.act.measure.${q}`, { ch: ch.toUpperCase() }), ctl ? () => ctl.measure(ch, q) : undefined, { type: 'measure', ch, qty: q, run: lastRun() });
          }
        }
        lens('scope01', t('f27.act.screen'));
        eye('scope01');
        break;
      }
      case 'board':
        break;
    }
    btn('insp', `🔍 ${t('f27.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f27.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f27.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (busy && o?.kind !== 'scope') btn('stopAll', `■ ${t('f27.act.stopScope')}`, () => D({ type: 'stopScope' }), 'btn ghost');
  if (w.gen.on && o?.kind !== 'generator') btn('offAll', `■ ${t('f27.act.genOff')}`, () => D({ type: 'genPower', on: false }), 'btn ghost');

  const desc = id ? describeObjectF27(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f27.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f27.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
