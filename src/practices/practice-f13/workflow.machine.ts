/**
 * Máquina de F13 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → calibrar el equilibrio → oscilación pequeña → variar la masa → explorar
 * el péndulo → analizar → informe).
 */
import { assign, setup } from 'xstate';
import type { F13StageFlags } from './evidence';

export interface F13WorkflowContext {
  flags: Partial<F13StageFlags>;
}

export type F13WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F13StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F13WorkflowContext, k: keyof F13StageFlags) => !!ctx.flags[k];

export const practiceF13Machine = setup({
  types: { context: {} as F13WorkflowContext, events: {} as F13WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    equilibrium: ({ context: c }) => f(c, 'equilibrium'),
    small: ({ context: c }) => f(c, 'smallOscillation'),
    masses: ({ context: c }) => f(c, 'masses'),
    pendulum: ({ context: c }) => f(c, 'pendulum'),
    compare: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF13',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'EQUILIBRIUM', guard: 'prepared' } },
        EQUILIBRIUM: { always: { target: 'SMALL', guard: 'equilibrium' } },
        SMALL: { always: { target: 'MASSES', guard: 'small' } },
        MASSES: { always: { target: 'PENDULUM', guard: 'masses' } },
        PENDULUM: { always: { target: 'ANALYZE', guard: 'pendulum' } },
        ANALYZE: { always: { target: 'REPORT', guard: 'compare' } },
        REPORT: { always: { target: 'COMPLETE', guard: 'report' } },
        COMPLETE: {},
        hist: { type: 'history', history: 'shallow' },
      },
    },
    SUBMISSION: { on: { CONFIRM: 'REVIEW', CANCEL: 'LAB.hist' } },
    REVIEW: { type: 'final' },
  },
});

export const F13_STAGE_ORDER = ['PREPARE', 'EQUILIBRIUM', 'SMALL', 'MASSES', 'PENDULUM', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f13StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
