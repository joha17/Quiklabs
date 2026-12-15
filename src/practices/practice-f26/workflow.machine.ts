/**
 * Máquina de F26 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → verificar → armar → cargar → oscilar → balance → evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F26StageFlags } from './evidence';

export interface F26WorkflowContext {
  flags: Partial<F26StageFlags>;
}

export type F26WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F26StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F26WorkflowContext, k: keyof F26StageFlags) => !!ctx.flags[k];

export const practiceF26Machine = setup({
  types: { context: {} as F26WorkflowContext, events: {} as F26WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    verified: ({ context: c }) => f(c, 'verified'),
    built: ({ context: c }) => f(c, 'built'),
    charged: ({ context: c }) => f(c, 'charged'),
    oscillated: ({ context: c }) => f(c, 'oscillated'),
    balance: ({ context: c }) => f(c, 'balance'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF26',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'VERIFY', guard: 'prepared' } },
        VERIFY: { always: { target: 'BUILD', guard: 'verified' } },
        BUILD: { always: { target: 'CHARGE', guard: 'built' } },
        CHARGE: { always: { target: 'OSCILLATE', guard: 'charged' } },
        OSCILLATE: { always: { target: 'BALANCE', guard: 'oscillated' } },
        BALANCE: { always: { target: 'ANALYZE', guard: 'balance' } },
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

export const F26_STAGE_ORDER = ['PREPARE', 'VERIFY', 'BUILD', 'CHARGE', 'OSCILLATE', 'BALANCE', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f26StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
