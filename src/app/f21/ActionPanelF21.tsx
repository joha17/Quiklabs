import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useF21 } from './store';
import { describeObjectF21 } from './describe';
import { HoldButton } from './ui';
import type { F21Command } from '../../simulation/f21-world/commands';
import type { ProbeId } from '../../simulation/f21-world/types';
import { eyeTargetFor } from './LensF21';

const fmt = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/**
 * Panel de acciones de F21: alternativa accesible a cada gesto con el ratón. Ejecuta EXACTAMENTE los mismos comandos
 * del dominio que el controlador (el carro de a 0,5 cm, la sonda de a 5°, la corriente de a 0,05 A, un lado de alambre
 * por vez); no es un atajo científico: no hay «medir B» ni «calcular el momento».
 */
export function ActionPanelF21() {
  const { t } = useTranslation();
  useF21((s) => s.version);
  const rt = useF21((s) => s.runtime);
  const stage = useF21((s) => s.stage);
  const sel = useF21((s) => s.selected);
  const held = useF21((s) => s.held);
  const dispatch = useF21((s) => s.dispatch);
  const toast = useF21((s) => s.toast);
  const demo = useF21((s) => !!s.demo);
  const setSettings = useF21((s) => s.setSettings);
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
      const k = `f21.cmd.${r.code}`;
      toast('warn', t(k) !== k ? t(k) : t('f21.cmd.FAILED'));
    }
    return r;
  };
  const D = (c: F21Command) => run(dispatch(c));
  const buttons: React.ReactNode[] = [];
  const add = (key: string, node: React.ReactNode) => buttons.push(<span key={key}>{node}</span>);
  const btn = (key: string, label: string, fn: () => unknown, cls = 'btn') => add(key, <button className={cls} onClick={() => run(fn() as never)}>{label}</button>);
  const hold = (key: string, label: string, fn: () => void, ms = 120) => add(key, <HoldButton onStart={() => startNudge(fn, ms)} onStop={stopNudge}>{label}</HoldButton>);
  const eye = (target = id) => btn('eye', `👁 ${t('f21.act.eyeLevel')}`, () => stage?.camera?.eyeLevel(eyeTargetFor(target)), 'btn ghost');
  const lens = (target: string, label: string) => btn(`lens${target}`, `📈 ${label}`, () => setSettings({ lens: target }), 'btn ghost');
  const get = () => useF21.getState().runtime!.world;
  const read = (key: string, label: string, viaCtl: (() => unknown) | undefined, c: F21Command) => btn(key, `🔍 ${label}`, () => viaCtl?.() ?? D(c), 'btn primary');

  if (id && o) {
    const toggle = (key: string, on: boolean, onKey: string, offKey: string, cmd: F21Command) => btn(key, t(on ? offKey : onKey), () => D(cmd), on ? 'btn ghost' : 'btn primary');
    const probeBtns = (pid: ProbeId) => {
      const pr = w.probes[pid];
      toggle(`conn${pid}`, pr.connected, 'f21.act.plug', 'f21.act.unplug', { type: 'connectProbe', id: pid, on: !pr.connected });
      toggle(`sleeve${pid}`, pr.sleeve, 'f21.act.sleeveOn', 'f21.act.sleeveOff', { type: 'sleeveProbe', id: pid, on: !pr.sleeve });
      btn(`zero${pid}`, t('f21.act.zero'), () => D({ type: 'zeroProbe', id: pid }));
      hold(`yawL${pid}`, `⟲ ${t('f21.act.yaw', { deg: fmt(pr.yawDeg, 0) })}`, () => void (ctl ? ctl.yawTo(pid, get().probes[pid].yawDeg + 5) : D({ type: 'rotateProbe', id: pid, yawDeg: get().probes[pid].yawDeg + 5 })), 200);
      hold(`yawR${pid}`, `⟳ ${t('f21.act.yawBack')}`, () => void (ctl ? ctl.yawTo(pid, get().probes[pid].yawDeg - 5) : D({ type: 'rotateProbe', id: pid, yawDeg: get().probes[pid].yawDeg - 5 })), 200);
      btn(`yaw90${pid}`, t('f21.act.yaw90'), () => D({ type: 'rotateProbe', id: pid, yawDeg: (pr.yawDeg + 90) % 360 }), 'btn ghost');
      btn(`pitch${pid}`, t(pr.pitchDeg === 0 ? 'f21.act.pitchUp' : 'f21.act.pitchFlat'), () => D({ type: 'tiltProbe', id: pid, pitchDeg: pr.pitchDeg === 0 ? 90 : 0 }), 'btn ghost');
      read(`read${pid}`, t('f21.act.readField'), ctl ? () => ctl.readField(pid) : undefined, { type: 'readField', id: pid });
    };
    switch (o.kind) {
      case 'compass':
        if (w.compass.onGrid) {
          const c = w.compass;
          hold('cxP', `→ x ${fmt(c.gx, 1)}`, () => void D({ type: 'placeCompass', onGrid: true, gx: get().compass.gx + 1, gy: get().compass.gy }), 250);
          hold('cxM', '← x', () => void D({ type: 'placeCompass', onGrid: true, gx: get().compass.gx - 1, gy: get().compass.gy }), 250);
          hold('cyP', `↑ y ${fmt(c.gy, 1)}`, () => void D({ type: 'placeCompass', onGrid: true, gx: get().compass.gx, gy: get().compass.gy + 1 }), 250);
          hold('cyM', '↓ y', () => void D({ type: 'placeCompass', onGrid: true, gx: get().compass.gx, gy: get().compass.gy - 1 }), 250);
          btn('home', t('f21.act.compassHome'), () => D({ type: 'placeCompass', onGrid: false }), 'btn ghost');
        } else btn('toGrid', t('f21.act.compassToGrid'), () => D({ type: 'placeCompass', onGrid: true, gx: 15, gy: 0 }), 'btn primary');
        read('readC', t('f21.act.readCompass'), ctl ? () => ctl.readCompass() : undefined, { type: 'readCompass', viewDeg: 0 });
        eye('compass01');
        break;
      case 'magnet':
      case 'tray':
        if (w.magnet.onGrid) {
          const m = w.magnet;
          btn('turn', t('f21.act.turnMagnet', { deg: m.deg }), () => D({ type: 'placeMagnet', onGrid: true, gx: m.gx, gy: m.gy, deg: (m.deg + 90) % 360 }));
          btn('store', t('f21.act.storeMagnet'), () => D({ type: 'placeMagnet', onGrid: false }), 'btn ghost');
        } else btn('place', t('f21.act.placeMagnet'), () => D({ type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 }), 'btn primary');
        break;
      case 'iron':
        btn('ironAway', t('f21.act.ironAway'), () => D({ type: 'moveIron', x: 525, y: 50 }), 'btn primary');
        hold('ironL', `← ${t('f21.act.ironLeft', { x: fmt(w.iron.x, 0) })}`, () => void D({ type: 'moveIron', x: get().iron.x - 2, y: get().iron.y }), 200);
        hold('ironR', `→ ${t('f21.act.ironRight')}`, () => void D({ type: 'moveIron', x: get().iron.x + 2, y: get().iron.y }), 200);
        break;
      case 'grid':
        toggle('level', w.gridLevel, 'f21.act.level', 'f21.act.unlevel', { type: 'levelGrid', on: !w.gridLevel });
        break;
      case 'probe':
        if (id === 'probe1') {
          const c = w.carriage;
          hold('gxP', `→ x ${fmt(c.gx, 1)} cm`, () => void D({ type: 'moveCarriage', gx: get().carriage.gx + 0.5, gy: get().carriage.gy }), 160);
          hold('gxM', '← x', () => void D({ type: 'moveCarriage', gx: get().carriage.gx - 0.5, gy: get().carriage.gy }), 160);
          hold('gyP', `↑ y ${fmt(c.gy, 1)} cm`, () => void D({ type: 'moveCarriage', gx: get().carriage.gx, gy: get().carriage.gy + 0.5 }), 160);
          hold('gyM', '↓ y', () => void D({ type: 'moveCarriage', gx: get().carriage.gx, gy: get().carriage.gy - 0.5 }), 160);
          probeBtns('p1');
        } else {
          hold('sP', `→ s ${fmt(w.probe2S, 1)} cm`, () => void D({ type: 'moveProbe2', s: get().probe2S + 0.5 }), 160);
          hold('sM', '← s', () => void D({ type: 'moveProbe2', s: get().probe2S - 0.5 }), 160);
          probeBtns('p2');
        }
        eye('teslameter01');
        break;
      case 'teslameter': {
        toggle('power', w.tesla.on, 'f21.act.on', 'f21.act.off', { type: 'teslaPower', on: !w.tesla.on });
        const nr = (w.tesla.rangeIdx + 1) % w.params.tesla.ranges.length;
        btn('range', t('f21.act.range', { ut: w.params.tesla.ranges[nr] }), () => D({ type: 'setRange', idx: nr }));
        for (const pid of ['p1', 'p2'] as const) {
          btn(`zero${pid}`, t('f21.act.zeroN', { n: pid === 'p1' ? 1 : 2 }), () => D({ type: 'zeroProbe', id: pid }));
          read(`read${pid}`, t('f21.act.readFieldN', { n: pid === 'p1' ? 1 : 2 }), ctl ? () => ctl.readField(pid) : undefined, { type: 'readField', id: pid });
        }
        lens('teslameter01', t('f21.act.screen'));
        eye('teslameter01');
        break;
      }
      case 'dip': {
        hold('azP', `⟲ ${t('f21.act.dipAz', { deg: fmt(w.dip.betaDeg, 0) })}`, () => void D({ type: 'rotateDip', deg: get().dip.betaDeg + 1 }), 120);
        hold('azM', `⟳ ${t('f21.act.dipAzBack')}`, () => void D({ type: 'rotateDip', deg: get().dip.betaDeg - 1 }), 120);
        read('readD', t('f21.act.readDip'), ctl ? () => ctl.readDip() : undefined, { type: 'readDip', viewDeg: 0 });
        const sites = Object.keys(w.params.sites);
        const next = sites[(sites.indexOf(w.params.site) + 1) % sites.length];
        btn('site', t('f21.act.site', { site: t(`f21.site.${next}`) }), () => D({ type: 'setSite', site: next }), 'btn ghost');
        eye('dip01');
        break;
      }
      case 'frame':
      case 'spool':
        btn('wind', t('f21.act.wind', { n: w.coil.sides }), () => D({ type: 'windSide', dir: 1 }), 'btn primary');
        btn('wind4', t('f21.act.windTurn'), () => {
          for (let k = 0; k < 4; k++) if (!D({ type: 'windSide', dir: 1 })?.ok) break;
        });
        btn('unwind', t('f21.act.unwind'), () => D({ type: 'windSide', dir: -1 }), 'btn ghost');
        if (o.kind === 'frame') {
          toggle('leadA', w.coil.leadA, 'f21.act.leadA', 'f21.act.leadAoff', { type: 'connectLead', end: 'a', on: !w.coil.leadA });
          toggle('leadB', w.coil.leadB, 'f21.act.leadB', 'f21.act.leadBoff', { type: 'connectLead', end: 'b', on: !w.coil.leadB });
          read('turns', t('f21.act.readTurns'), ctl ? () => ctl.readTurns() : undefined, { type: 'readTurns' });
          eye('frame01');
        }
        break;
      case 'reverser':
        for (const sgn of [1, 0, -1] as const) btn(`pol${sgn}`, t(`f21.act.pol${sgn > 0 ? 'Pos' : sgn < 0 ? 'Neg' : 'Off'}`), () => D({ type: 'setPolarity', sign: sgn }), w.coil.polarity === sgn ? 'btn primary' : 'btn ghost');
        break;
      case 'supply': {
        const sp = w.supply;
        toggle('power', sp.on, 'f21.act.on', 'f21.act.off', { type: 'supplyPower', on: !sp.on });
        const setI = (v: number) => (ctl ? ctl.currentTo(v) : D({ type: 'setCurrent', a: Math.round(v * 100) / 100 }));
        const setV = (v: number) => (ctl ? ctl.voltageTo(v) : D({ type: 'setVoltage', v: Math.round(v * 10) / 10 }));
        hold('iUp', `▲ ${t('f21.act.iUp', { a: fmt(sp.iSet, 2) })}`, () => void setI(get().supply.iSet + 0.05), 180);
        hold('iDown', `▼ ${t('f21.act.iDown')}`, () => void setI(get().supply.iSet - 0.05), 180);
        hold('vUp', `▲ ${t('f21.act.vUp', { v: fmt(sp.vSet, 1) })}`, () => void setV(get().supply.vSet + 0.5), 180);
        hold('vDown', `▼ ${t('f21.act.vDown')}`, () => void setV(get().supply.vSet - 0.5), 180);
        lens('supply01', t('f21.act.screen'));
        eye('supply01');
        break;
      }
      case 'ammeter':
        read('current', t('f21.act.readCurrent'), ctl ? () => ctl.readCurrent() : undefined, { type: 'readCurrent' });
        eye('ammeter01');
        break;
      case 'thermo':
        read('temp', t('f21.act.readTemp'), ctl ? () => ctl.readTemperature() : undefined, { type: 'readTemperature' });
        eye('thermo01');
        break;
    }
    btn('insp', `🔍 ${t('f21.act.inspect')}`, () => {
      D({ type: 'inspect', target: id });
      stage?.focusObject(id, 4);
    }, 'btn ghost');
  }
  btn('close', `✅ ${t('f21.act.closeStation')}`, () => D({ type: 'closeStation' }), 'btn ghost');
  if (w.safety.block) btn('ack', `⚠ ${t('f21.act.acknowledge')}`, () => D({ type: 'acknowledge' }), 'btn primary');
  if (w.supply.on && o?.kind !== 'supply') btn('supplyOff', `■ ${t('f21.act.supplyOff')}`, () => D({ type: 'supplyPower', on: false }), 'btn ghost');

  const desc = id ? describeObjectF21(w, id) : '';
  return (
    <section id="actions" className={`actions${demo ? ' demo-locked' : ''}`} aria-label={t('f21.act.title')} aria-disabled={demo || undefined}>
      <div className="desc" id="action-desc" aria-live="polite">{id ? desc : t('f21.act.none')}</div>
      <div className="row">{buttons}</div>
    </section>
  );
}
