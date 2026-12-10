/**
 * Máquina de F14 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → caracterizar sin pérdidas → activar el amortiguamiento → comparar
 * regímenes → forzar el sistema → evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F14StageFlags } from './evidence';

export interface F14WorkflowContext {
  flags: Partial<F14StageFlags>;
}

export type F14WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F14StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F14WorkflowContext, k: keyof F14StageFlags) => !!ctx.flags[k];

export const practiceF14Machine = setup({
  types: { context: {} as F14WorkflowContext, events: {} as F14WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    free: ({ context: c }) => f(c, 'free'),
    damped: ({ context: c }) => f(c, 'damped'),
    regimes: ({ context: c }) => f(c, 'regimes'),
    forced: ({ context: c }) => f(c, 'forced'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF14',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'FREE', guard: 'prepared' } },
        FREE: { always: { target: 'DAMPED', guard: 'free' } },
        DAMPED: { always: { target: 'REGIMES', guard: 'damped' } },
        REGIMES: { always: { target: 'FORCED', guard: 'regimes' } },
        FORCED: { always: { target: 'ANALYZE', guard: 'forced' } },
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

export const F14_STAGE_ORDER = ['PREPARE', 'FREE', 'DAMPED', 'REGIMES', 'FORCED', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f14StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
