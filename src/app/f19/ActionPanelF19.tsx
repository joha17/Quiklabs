import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useF19 } from './store';
import { describeObjectF19 } from './describe';
import { HoldButton } from './ui';
import type { F19Command } from '../../simulation/f19-world/commands';
import { COMP_IDS, DIAL, type CompId, type DialPos, type MeterId, type TipId } from '../../simulation/f19-world/types';
import { isPlugPoint } from '../../simulation/f19-world/geometry';
import { busyF19 } from '../../simulation/f19-world/world';
import { eyeTargetFor } from './LensF19';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

const TIPS_OF: Record<string, TipId[]> = {
  leads: ['psP', 'psN'],
  mm1: ['m1R', 'm1K'],
  mm2: ['m2R', 'm2K'],
  jumpers: ['j1a', 'j1b', 'j2a', 'j2b', 'j3a', 'j3b'],
};

/** Formulario accesible para enchufar una punta: punta, lugar escrito (a8, +3, S+, REF−, X:r100:a) y botones. */
function PlugForm({ tips, run }: { tips: TipId[]; run: (c: F19Command) => unknown }) {
  const { t } = useTranslation();
  const [tip, setTip] = useState<TipId>(tips[0]);
  const [at, setAt] = useState('');
  const norm = (s: string) => s.trim().replace('−', '-').replace(/^ref([+-])$/i, 'REF$1').replace(/^s([+-])$/i, 'S$1');
  return (
    <span className="plug-form" style={{ display: 'inline-flex', gap: '0.3rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <select aria-label={t('f19.act.tip')} value={tip} onChange={(e) => setTip(e.target.value as TipId)}>
        {tips.map((x) => <option key={x} value={x}>{t(`f19.tip.${x}`)}</option>)}
      </select>
      <input aria-label={t('f19.act.where')} placeholder={t('f19.act.wherePh')} value={at} size={8} onChange={(e) => setAt(e.target.value)} />
      <button className="btn primary" disabled={!isPlugPoint(norm(at))} onClick={() => run({ type: 'plug', tip, at: norm(at) })}>{t('f19.act.plug')}</button>
      <button className="btn ghost" onClick={() => run({ type: 'plug', tip, at: null })}>{t('f19.act.unplug')}</button>
    </span>
  );
}

/** Formulario accesible para insertar un componente: agujeros de las dos patas. */
function InsertForm({ comp, run }: { comp: CompId; run: (c: F19Command) => unknown }) {
  const { t } = useTranslation();
  const [a, setA] = useState('c8');
  const [b, setB] = useState('c12');
  return (
    <span className="plug-form" style={{ display: 'inline-flex', gap: '0.3rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <input aria-label={t('f19.act.legA')} value={a} size={4} onChange={(e) => setA(e.target.value.trim())} />
      <input aria-label={t('f19.act.legB')} value={b} size={4} onChange={(e) => setB(e.target.value.trim())} />
      <button className="btn primary" onClick={() => run({ type: 'insert', comp, a, b })}>{t('f19.act.insert')}</button>
    </span>
  );
}

/**
 * Panel de acciones de F19: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (la tensión de a 0,1 V, el límite de a 0,01 A, el selector de a una posición, cada
 * punta a un agujero escrito); no es un atajo científico: no hay «medir R» ni «armar el circuito».
 */
export function ActionPanelF19() {
  const { t } = useTranslation();
  useF19((s) => s.version);
  const rt = useF19((s) => s.runtime);
  const stage = useF19((s) => s.stage);
  const sel = useF19((s) => s.selected);
  const dispatch = useF19((s) => s.dispatch);
  const toast = useF19((s) => s.toast);
  const demo = useF19((s) => !!s.demo);
  const setSettings = useF19((s) => s.setSettings);
  const nudge = useRef<number | null>(null);
  if (!rt) return null;
  const w = rt.world;
  const ctl = stage?.controller;
  const id = sel;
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
      const k = `f19.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f19.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F19Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f19.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const get = () => useF19.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F19Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');
  const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F19Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');

  if (id && o) {
    switch (o.kind) {
      case 'board':
        toggle('secure', w.board.secured, 'f19.act.secure', 'f19.act.release', { type: 'secureBoard', on: !w.board.secured });
        break;
      case 'supply': {
        const S = w.supply;
        toggle('out', S.out, 'f19.act.outOn', 'f19.act.outOff', { type: 'supplyOutput', on: !S.out });
        const setV = (v: number) => (ctl ? ctl.voltageTo(v) : D({ type: 'setVoltage', v: Math.max(0, Math.round(v * 100) / 100) }));
        const setI = (a: number) => (ctl ? ctl.limitTo(a) : D({ type: 'setCurrentLimit', a: Math.round(a * 100) / 100 }));
        hold('vUp', `▲ ${t('f19.act.voltUp', { v: fmt(S.vSet, 2) })}`, () => void setV(get().supply.vSet + 0.1), 180);
        hold('vDown', `▼ ${t('f19.act.voltDown')}`, () => void setV(get().supply.vSet - 0.1), 180);
        hold('vUp1', '⏫ +1 V', () => void setV(get().supply.vSet + 1), 250);
        hold('vDown1', '⏬ −1 V', () => void setV(get().supply.vSet - 1), 250);
        hold('iUp', `▲ ${t('f19.act.limitUp', { a: fmt(S.iLim, 2) })}`, () => void setI(get().supply.iLim + 0.01), 180);
        hold('iDown', `▼ ${t('f19.act.limitDown')}`, () => void setI(get().supply.iLim - 0.01), 180);
        toggle('tilt', S.tilted, 'f19.act.tilt', 'f19.act.level', { type: 'tiltSupply', on: !S.tilted });
        read('readV', t('f19.act.readNeedleV'), ctl ? () => ctl.readSupply('V') : undefined, { type: 'readSupply', what: 'V', viewDeg: 0 });
        read('readI', t('f19.act.readNeedleI'), ctl ? () => ctl.readSupply('I') : undefined, { type: 'readSupply', what: 'I', viewDeg: 0 });
        lens('ps01', t('f19.act.needles'));
        eye('needleV');
        add('plug', <PlugForm tips={TIPS_OF.leads} run={D} />);
        break;
      }
      case 'lead':
      case 'jumper':
        add('plug', <PlugForm tips={TIPS_OF[id]} run={D} />);
        break;
      case 'resistor':
      case 'lamp': {
        const c = w.comps[id as CompId];
        if (c.at) btn('remove', t('f19.act.remove'), () => (ctl ? ctl.remove(id as CompId) : D({ type: 'remove', comp: id as CompId })), 'btn ghost');
        else add('insert', <InsertForm comp={id as CompId} run={D} />);
        if (id !== 'lamp') {
          btn('clipBody', t('f19.act.clipBody'), () => D({ type: 'clipThermo', comp: id as CompId, spot: 'body' }));
          btn('clipLeg', t('f19.act.clipLeg'), () => D({ type: 'clipThermo', comp: id as CompId, spot: 'leg' }), 'btn ghost');
        }
        break;
      }
      case 'meter': {
        const m: MeterId = id === 'mm2' ? 'm2' : 'm1';
        const st = w.meters[m];
        add('dial', (
          <select aria-label={t('f19.act.dial')} value={st.dial} onChange={(e) => D({ type: 'setDial', meter: m, pos: e.target.value as DialPos })}>
            {DIAL.map((d) => <option key={d} value={d}>{t(`f19.dial.${d}`)}</option>)}
          </select>
        ));
        btn('rel', t('f19.act.rel'), () => D({ type: 'meterRel', meter: m }));
        btn('cal', t('f19.act.cal'), () => D({ type: 'calibrateMeter', meter: m }));
        btn('rate', t(st.rate === 'fast' ? 'f19.act.rateSlow' : 'f19.act.rateFast'), () => D({ type: 'setMeterRate', meter: m, rate: st.rate === 'fast' ? 'slow' : 'fast' }), 'btn ghost');
        if (!st.fuseOk) btn('fuse', t('f19.act.fuse'), () => D({ type: 'replaceFuse', meter: m }), 'btn primary');
        read('read', t('f19.act.readMeter'), ctl ? () => ctl.readMeter(m) : undefined, { type: 'readMeter', meter: m });
        lens(id, t('f19.act.screen'));
        eye(id);
        add('plug', <PlugForm tips={TIPS_OF[id]} run={D} />);
        break;
      }
      case 'thermocouple':
        toggle('pw', w.thermo.on, 'f19.act.thermoOn', 'f19.act.thermoOff', { type: 'thermoPower', on: !w.thermo.on });
        if (w.thermo.clip) btn('unclip', t('f19.act.unclip'), () => D({ type: 'clipThermo', comp: null }), 'btn ghost');
        read('temp', t('f19.act.readTemp'), ctl ? () => ctl.readTemperature() : undefined, { type: 'readTemperature' });
        lens('thermo01', t('f19.act.screen'));
        eye('thermo01');
        break;
      case 'tray':
        for (const c of COMP_IDS) if (w.comps[c].at) btn(`rm${c}`, t('f19.act.removeComp', { comp: t(`f19.obj.${c}`) }), () => D({ type: 'remove', comp: c }), 'btn ghost');
        break;
    }
    btn('insp', `🔍 ${t('f19.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f19.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f19.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (busyF19(w) && w.supply.out && o?.kind !== 'supply') btn('outOff', `■ ${t('f19.act.outOff')}`, () => D({ type: 'supplyOutput', on: false }), 'btn ghost');

  const desc = id ? describeObjectF19(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f19.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f19.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
