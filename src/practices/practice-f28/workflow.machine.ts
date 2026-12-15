/**
 * Máquina de F28 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → calibrar la red con el Hg → espectro solar → ley de la distancia →
 * polarizadores y filtros → evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F28StageFlags } from './evidence';

export interface F28WorkflowContext {
  flags: Partial<F28StageFlags>;
}

export type F28WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F28StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F28WorkflowContext, k: keyof F28StageFlags) => !!ctx.flags[k];

export const practiceF28Machine = setup({
  types: { context: {} as F28WorkflowContext, events: {} as F28WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    calibrated: ({ context: c }) => f(c, 'calibrated'),
    spectrum: ({ context: c }) => f(c, 'spectrum'),
    distance: ({ context: c }) => f(c, 'distance'),
    optics: ({ context: c }) => f(c, 'optics'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF28',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'CALIBRATE', guard: 'prepared' } },
        CALIBRATE: { always: { target: 'SPECTRUM', guard: 'calibrated' } },
        SPECTRUM: { always: { target: 'DISTANCE', guard: 'spectrum' } },
        DISTANCE: { always: { target: 'OPTICS', guard: 'distance' } },
        OPTICS: { always: { target: 'ANALYZE', guard: 'optics' } },
        ANALYZE: { always: { target: 'REPORT', guard: 'evaluate' } },
        REPORT: { always: { target: 'COMPLETE', guard: 'report' } },
        COMPLETE: {},
        hist: { type: 'history', history: 'shallow' },
      },
    },
    SUBMISSION: { on: { CONFIRM: 'REVIEW', CANCEL: 'LAB.hist' } },
    REVIEW: { type: 'final' },
  },
});

export const F28_STAGE_ORDER = ['PREPARE', 'CALIBRATE', 'SPECTRUM', 'DISTANCE', 'OPTICS', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f28StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
