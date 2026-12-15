/**
 * Máquina de F20 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → mapa de la placa → serie → paralelo → red mixta → falla → evaluar →
 * informe).
 */
import { assign, setup } from 'xstate';
import type { F20StageFlags } from './evidence';

export interface F20WorkflowContext {
  flags: Partial<F20StageFlags>;
}

export type F20WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F20StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F20WorkflowContext, k: keyof F20StageFlags) => !!ctx.flags[k];

export const practiceF20Machine = setup({
  types: { context: {} as F20WorkflowContext, events: {} as F20WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    board: ({ context: c }) => f(c, 'board'),
    series: ({ context: c }) => f(c, 'series'),
    parallel: ({ context: c }) => f(c, 'parallel'),
    mixed: ({ context: c }) => f(c, 'mixed'),
    fault: ({ context: c }) => f(c, 'fault'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF20',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'BOARD', guard: 'prepared' } },
        BOARD: { always: { target: 'SERIES', guard: 'board' } },
        SERIES: { always: { target: 'PARALLEL', guard: 'series' } },
        PARALLEL: { always: { target: 'MIXED', guard: 'parallel' } },
        MIXED: { always: { target: 'FAULT', guard: 'mixed' } },
        FAULT: { always: { target: 'ANALYZE', guard: 'fault' } },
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

export const F20_STAGE_ORDER = ['PREPARE', 'BOARD', 'SERIES', 'PARALLEL', 'MIXED', 'FAULT', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f20StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
