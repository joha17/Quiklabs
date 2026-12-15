/**
 * Máquina de F30 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → alinear → rendija simple → doble rendija → serie en distancia → evaluar →
 * informe).
 */
import { assign, setup } from 'xstate';
import type { F30StageFlags } from './evidence';

export interface F30WorkflowContext {
  flags: Partial<F30StageFlags>;
}

export type F30WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F30StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F30WorkflowContext, k: keyof F30StageFlags) => !!ctx.flags[k];

export const practiceF30Machine = setup({
  types: { context: {} as F30WorkflowContext, events: {} as F30WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    aligned: ({ context: c }) => f(c, 'aligned'),
    single: ({ context: c }) => f(c, 'single'),
    double: ({ context: c }) => f(c, 'double'),
    distance: ({ context: c }) => f(c, 'distance'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF30',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'ALIGN', guard: 'prepared' } },
        ALIGN: { always: { target: 'SINGLE', guard: 'aligned' } },
        SINGLE: { always: { target: 'DOUBLE', guard: 'single' } },
        DOUBLE: { always: { target: 'DISTANCE', guard: 'double' } },
        DISTANCE: { always: { target: 'ANALYZE', guard: 'distance' } },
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

export const F30_STAGE_ORDER = ['PREPARE', 'ALIGN', 'SINGLE', 'DOUBLE', 'DISTANCE', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f30StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
