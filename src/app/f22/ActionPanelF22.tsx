import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF22 } from './store';
import { describeObjectF22 } from './describe';
import { HoldButton } from './ui';
import type { F22Command } from '../../simulation/f22-world/commands';
import { PLATE_IDS, PLATE_CM } from '../../simulation/f22-world/geometry';
import type { LeadId, LeadTarget } from '../../simulation/f22-world/types';
import { eyeTargetFor } from './LensF22';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F22: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (la corriente de a 0,05 A, el campo de a 0,005 T, el brazo de a 0,25 cm, el
 * goniómetro de a 5°); no es un atajo científico: no hay «medir B» ni «calcular la fuerza».
 */
export function ActionPanelF22() {
  const { t } = useTranslation();
  useF22((s) => s.version);
  const rt = useF22((s) => s.runtime);
  const stage = useF22((s) => s.stage);
  const sel = useF22((s) => s.selected);
  const held = useF22((s) => s.held);
  const dispatch = useF22((s) => s.dispatch);
  const toast = useF22((s) => s.toast);
  const demo = useF22((s) => !!s.demo);
  const setSettings = useF22((s) => s.setSettings);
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
      const k = `f22.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f22.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F22Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f22.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const get = () => useF22.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F22Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');

  if (id && o) {
    const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F22Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
    const src = w.source;
    const plugLead = (lead: LeadId, to: Exclude<LeadTarget, null>) => {
      const cur = w.leads[lead].to;
      btn(`lead-${lead}-${to}`, t(cur === to ? 'f22.act.unplugLead' : 'f22.act.plugLead', { lead: t(`f22.lead.${lead}`), to: t(`f22.target.${to}`) }), () => D({ type: 'connectLead', lead, to: cur === to ? null : to }), cur === to ? 'btn ghost' : 'btn');
    };
    switch (o.kind) {
      case 'source':
        toggle('out', src.output, 'f22.act.outputOn', 'f22.act.outputOff', { type: 'sourceOutput', on: !src.output });
        hold('iUp', `▲ ${t('f22.act.currentUp', { a: fmt(src.iSet, 2) })}`, () => void D({ type: 'setCurrent', a: Math.round((get().source.iSet + 0.05) * 100) / 100 }), 160);
        hold('iDown', `▼ ${t('f22.act.currentDown')}`, () => void D({ type: 'setCurrent', a: Math.max(0, Math.round((get().source.iSet - 0.05) * 100) / 100) }), 160);
        btn('pol', t('f22.act.polarity', { p: src.polarity > 0 ? '+' : '−' }), () => D({ type: 'setPolarity', p: src.polarity === 1 ? -1 : 1 }));
        btn('estop', `⛔ ${t('f22.act.estop')}`, () => D({ type: 'emergencyStop' }), 'btn ghost');
        eye('source01');
        break;
      case 'ammeter': {
        const nr = (w.ammeter.rangeIdx + 1) % w.params.ammeter.ranges.length;
        btn('range', t('f22.act.ammRange', { a: w.params.ammeter.ranges[nr] }), () => D({ type: 'setAmmeterRange', idx: nr }));
        read('readI', t('f22.act.readCurrent'), ctl ? () => ctl.readCurrent() : undefined, { type: 'readCurrent' });
        lens('ammeter01', t('f22.act.screen'));
        eye('ammeter01');
        break;
      }
      case 'leads':
        plugLead('red', 'ammeter');
        for (const to of ['holder', 'stage'] as const) plugLead('black', to);
        for (const to of ['holder', 'stage'] as const) plugLead('blue', to);
        for (const l of ['red', 'black', 'blue'] as const) if (w.leads[l].to && !w.leads[l].tight) btn(`tight-${l}`, t('f22.act.tighten', { lead: t(`f22.lead.${l}`) }), () => D({ type: 'tightenLead', lead: l }), 'btn primary');
        break;
      case 'balance':
        btn('tare', t('f22.act.tare'), () => D({ type: 'tareBalance' }), 'btn');
        read('readM', t('f22.act.readMass'), ctl ? () => ctl.readMass() : undefined, { type: 'readMass' });
        lens('balance01', t('f22.act.screen'));
        eye('balance01');
        break;
      case 'magnets':
      case 'magbox':
        btn('magUp', t('f22.act.magnetsUp', { n: w.magnets.n }), () => D({ type: 'setMagnets', n: w.magnets.n + 1 }));
        btn('magDown', t('f22.act.magnetsDown'), () => D({ type: 'setMagnets', n: w.magnets.n - 1 }));
        btn('magFlip', t('f22.act.flipMagnets'), () => D({ type: 'flipMagnets' }), 'btn ghost');
        break;
      case 'stand':
        hold('armUp', `▲ ${t('f22.act.armUp', { z: fmt(w.stand.armZ, 2) })}`, () => void D({ type: 'setArm', z: Math.round((get().stand.armZ + 0.25) * 100) / 100 }), 160);
        hold('armDown', `▼ ${t('f22.act.armDown')}`, () => void D({ type: 'setArm', z: Math.round((get().stand.armZ - 0.25) * 100) / 100 }), 160);
        hold('alF', `↑ ${t('f22.act.alignBack', { dy: fmt(w.stand.dy, 2) })}`, () => void D({ type: 'alignStand', dy: Math.round((get().stand.dy + 0.05) * 100) / 100 }), 200);
        hold('alB', `↓ ${t('f22.act.alignFront')}`, () => void D({ type: 'alignStand', dy: Math.round((get().stand.dy - 0.05) * 100) / 100 }), 200);
        if (w.stand.plate) toggle('clamp', w.stand.clamped, 'f22.act.clamp', 'f22.act.unclamp', { type: 'clampPlate', on: !w.stand.clamped });
        break;
      case 'plate':
      case 'rack':
        for (const p of PLATE_IDS) btn(`pl-${p}`, t(w.stand.plate === p ? 'f22.act.unmountPlate' : 'f22.act.mountPlate', { cm: PLATE_CM[p] }), () => D({ type: 'mountPlate', plate: w.stand.plate === p ? null : p }), w.stand.plate === p ? 'btn ghost' : 'btn');
        if (w.stand.plate) toggle('clampP', w.stand.clamped, 'f22.act.clamp', 'f22.act.unclamp', { type: 'clampPlate', on: !w.stand.clamped });
        break;
      case 'ruler':
        if (w.stand.plate) read('ruler', t('f22.act.readRuler'), ctl ? () => ctl.readRuler() : undefined, { type: 'readRuler', viewDeg: 0 });
        eye('ruler01');
        break;
      case 'teslameter':
      case 'probe': {
        const pr = w.probe;
        toggle('plugP', pr.connected, 'f22.act.plug', 'f22.act.unplug', { type: 'connectProbe', on: !pr.connected });
        for (const at of ['rest', 'gap', 'em'] as const) if (pr.at !== at) btn(`at-${at}`, t('f22.act.placeProbe', { at: t(`f22.probeAt.${at}`) }), () => D({ type: 'placeProbe', at }));
        btn('flipP', t('f22.act.flipProbe'), () => D({ type: 'flipProbe' }), 'btn ghost');
        btn('zeroP', t('f22.act.zeroProbe'), () => D({ type: 'zeroProbe' }));
        const nr = (pr.rangeIdx + 1) % w.params.probe.ranges.length;
        btn('rangeP', t('f22.act.probeRange', { t: fmt(w.params.probe.ranges[nr], 1) }), () => D({ type: 'setProbeRange', idx: nr }));
        read('readB', t('f22.act.readField'), ctl ? () => ctl.readField() : undefined, { type: 'readField' });
        lens('tesla01', t('f22.act.screen'));
        eye('tesla01');
        break;
      }
      case 'electromagnet':
      case 'fieldctl':
        toggle('em', w.em.on, 'f22.act.emOn', 'f22.act.emOff', { type: 'emPower', on: !w.em.on });
        hold('bUp', `▲ ${t('f22.act.fieldUp', { t: fmt(w.em.bSet, 3) })}`, () => void D({ type: 'setField', t: Math.round((get().em.bSet + 0.005) * 1000) / 1000 }), 160);
        hold('bDown', `▼ ${t('f22.act.fieldDown')}`, () => void D({ type: 'setField', t: Math.max(0, Math.round((get().em.bSet - 0.005) * 1000) / 1000) }), 160);
        btn('emPol', t('f22.act.emPolarity', { p: w.em.polarity > 0 ? '+' : '−' }), () => D({ type: 'setEmPolarity', p: w.em.polarity === 1 ? -1 : 1 }));
        eye('fieldctl01');
        break;
      case 'goniometer': {
        const sg = w.stage;
        toggle('lock', sg.locked, 'f22.act.lock', 'f22.act.unlock', { type: 'lockStage', on: !sg.locked });
        hold('angUp', `↻ ${t('f22.act.angleUp', { deg: fmt(sg.theta, 0) })}`, () => void D({ type: 'setAngle', deg: Math.round(get().stage.theta / 5) * 5 + 5 }), 220);
        hold('angDown', `↺ ${t('f22.act.angleDown')}`, () => void D({ type: 'setAngle', deg: Math.round(get().stage.theta / 5) * 5 - 5 }), 220);
        read('readA', t('f22.act.readAngle'), ctl ? () => ctl.readAngle() : undefined, { type: 'readAngle' });
        eye('stage01');
        break;
      }
      case 'rod':
      case 'loop': {
        const m = o.kind;
        btn('mnt', t(w.stage.mount === m ? 'f22.act.unmountStage' : 'f22.act.mountStage'), () => D({ type: 'mountStage', mount: w.stage.mount === m ? null : m }), w.stage.mount === m ? 'btn ghost' : 'btn primary');
        break;
      }
      case 'fsensor':
        toggle('plugS', w.fsensor.connected, 'f22.act.plug', 'f22.act.unplug', { type: 'connectSensor', on: !w.fsensor.connected });
        btn('zeroS', t('f22.act.zeroSensor'), () => D({ type: 'zeroSensor' }));
        read('readF', t('f22.act.readForce'), ctl ? () => ctl.readForce() : undefined, { type: 'readForce' });
        read('readT', t('f22.act.readTorque'), ctl ? () => ctl.readTorque() : undefined, { type: 'readTorque' });
        lens('fsensor01', t('f22.act.screen'));
        eye('fsensor01');
        break;
      case 'thermometer':
        read('temp', t('f22.act.readTemp'), ctl ? () => ctl.readTemperature() : undefined, { type: 'readTemperature' });
        break;
      default:
        break;
    }
    btn('insp', `🔍 ${t('f22.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f22.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f22.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (w.source.output && o?.kind !== 'source') btn('outOff', `■ ${t('f22.act.outputOff')}`, () => D({ type: 'sourceOutput', on: false }), 'btn ghost');

  const desc = id ? describeObjectF22(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f22.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f22.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
