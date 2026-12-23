/** Acceso a los textos del atlas (`locales/es/atlas.json`) y formato de números. Aquí no se escriben frases. */
import { ACTORS, type ActorDef } from '../../atlas/actors';
import { OBS, paramDef } from '../../atlas/params';
import { PROCESSES, MENU } from '../../atlas/processes';
import { SCENE_IDS, partsOf } from '../../atlas/structures';
import { SESSIONS } from '../../atlas/sessions';
import type { AtlasId } from '../../labs/registry';
import type { AtlasWorld, Params, Reading } from '../../simulation/atlas-world/types';
import { bioSeconds, niceTime } from '../../simulation/core/units';
import { MODELS } from '../../simulation/atlas-models';
import i18n, { t } from '../i18n';

export const u = (key: string, o?: Record<string, unknown>): string => t(`atlas.ui.${key}`, o);
export const partName = (id: string) => t(`atlas.part.${id}.n`);
export const sceneName = (id: string) => t(`atlas.scene.${id}.n`);
export const processName = (id: string) => t(`atlas.process.${id}.n`);
export const paramName = (id: string) => t(`atlas.param.${id}.n`);
export const obsName = (id: string) => t(`atlas.obs.${id}`);
export const unitName = (id: string) => (id ? t(`atlas.unit.${id}`) : '');
export const sessionName = (id: AtlasId) => t(`atlas.session.${id}.n`);
export const actorName = (a: ActorDef) => t(`atlas.${a.name}${a.name.startsWith('part.') ? '.n' : ''}`);

export const num = (x: number, digits = 0): string => x.toLocaleString('es-CR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function readingText(r: Reading): string {
  if (!r.valid || r.value === null) return u('noReading');
  if (typeof r.value === 'string') {
    const k = `atlas.option.${r.value}`;
    return i18n.exists(k) ? t(k) : r.value;
  }
  const d = OBS[r.id];
  const unit = unitName(d.unit);
  const v = num(Object.is(r.value, -0) ? 0 : r.value, d.d);
  return unit ? `${v} ${unit}` : v;
}

export function paramText(id: string, value: number | string | boolean, unit = true): string {
  const d = paramDef(id)!;
  if (d.kind === 'flag') return u(value ? 'yes' : 'no');
  if (d.kind === 'opt') return t(`atlas.option.${value}`);
  const x = Number(value);
  if (d.unit === 'loghz') return `${num(10 ** x)}${unit ? ` ${unitName('Hz')}` : ''}`;
  const digits = (String(d.step).split('.')[1] ?? '').length;
  return `${num(x, digits)} ${unit ? unitName(d.unit!) : ''}`.trim();
}

export interface StageText { n: string; d: string }
/** Fases del proceso; algunas dependen de una opción (`protein_nak`, `gameto_egg`). */
export function stagesOf(processId: string, params: Params): StageText[] {
  const d = PROCESSES[processId];
  const [key] = d.stages;
  const read = (k: string) => i18n.t(`atlas.stage.${k}`, { returnObjects: true }) as unknown;
  for (const v of Object.values({ ...params, ...d.fixed })) {
    if (typeof v === 'string' && i18n.exists(`atlas.stage.${key}_${v}`)) return read(`${key}_${v}`) as StageText[];
  }
  const r = read(key);
  return Array.isArray(r) ? (r as StageText[]) : [];
}

export function bioTimeText(w: AtlasWorld): { time: string; rate: string } | null {
  if (!w.model || !w.modelId) return null;
  const m = MODELS[w.modelId];
  const s = bioSeconds(w.model.bt, m.unit);
  if (s === null) return { time: u('didacticTime'), rate: u('didacticRate') };
  const q = niceTime(s);
  const per = w.model.t > 0 ? niceTime(s / w.model.t) : null;
  return { time: `${num(q.value, q.digits)} ${unitName(q.unit)}`, rate: per && per.value > 0 ? u('rate', { v: `${num(per.value, per.digits)} ${unitName(per.unit)}` }) : '' };
}

export const lengthText = (q: { value: number; unit: string; digits: number }): string => `${num(q.value, q.digits)} ${unitName(q.unit)}`;

// ── Búsqueda ──
export interface Entry { kind: 'process' | 'scene' | 'part' | 'actor'; id: string; name: string; sub: string; norm: string }
export const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
let index: Entry[] | null = null;

/** Vista donde se muestra una pieza: la abierta, otra de la sesión o la primera que la tenga. */
export function homeOfPart(part: string, session: AtlasId, current: string): string {
  if (partsOf(current).includes(part)) return current;
  return SESSIONS[session].structureIds.find((s) => partsOf(s).includes(part)) ?? SCENE_IDS.find((s) => partsOf(s).includes(part))!;
}

export function searchIndex(): Entry[] {
  if (index) return index;
  const e = (kind: Entry['kind'], id: string, name: string, sub: string): Entry => ({ kind, id, name, sub, norm: normalize(name) });
  const first = new Map<string, string>();
  for (const s of SCENE_IDS) for (const p of partsOf(s)) if (!first.has(p)) first.set(p, s);
  const group = (id: string) => MENU.find((g) => g.items.includes(id))!.group;
  index = [
    ...Object.keys(PROCESSES).map((id) => e('process', id, processName(id), t(`atlas.group.${group(id)}`))),
    ...ACTORS.map((a) => e('actor', a.id, actorName(a), t(`atlas.cls.${a.cls}`))),
    ...SCENE_IDS.map((id) => e('scene', id, sceneName(id), u('kind.scene'))),
    ...[...first].map(([p, s]) => e('part', p, partName(p), sceneName(s))),
  ];
  return index;
}

export function search(q: string, max = 40): Entry[] {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const score = (e: Entry) => (e.norm === words.join(' ') ? 0 : e.norm.startsWith(words[0]) ? 1 : e.norm.includes(` ${words[0]}`) ? 2 : 3);
  return searchIndex().filter((e) => words.every((w) => e.norm.includes(w))).map((e, i) => ({ e, s: score(e), i })).sort((a, b) => a.s - b.s || a.i - b.i).slice(0, max).map((x) => x.e);
}
