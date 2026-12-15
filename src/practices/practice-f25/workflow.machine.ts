/**
 * Máquina de F25 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → diseñar → conectar → encender → descargar → analizar → informe).
 */
import { assign, setup } from 'xstate';
import type { F25StageFlags } from './evidence';

export interface F25WorkflowContext {
  flags: Partial<F25StageFlags>;
}

export type F25WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F25StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F25WorkflowContext, k: keyof F25StageFlags) => !!ctx.flags[k];

export const practiceF25Machine = setup({
  types: { context: {} as F25WorkflowContext, events: {} as F25WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    designed: ({ context: c }) => f(c, 'designed'),
    connected: ({ context: c }) => f(c, 'connected'),
    energized: ({ context: c }) => f(c, 'energized'),
    discharged: ({ context: c }) => f(c, 'discharged'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF25',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'DESIGN', guard: 'prepared' } },
        DESIGN: { always: { target: 'CONNECT', guard: 'designed' } },
        CONNECT: { always: { target: 'ENERGIZE', guard: 'connected' } },
        ENERGIZE: { always: { target: 'DISCHARGE', guard: 'energized' } },
        DISCHARGE: { always: { target: 'ANALYZE', guard: 'discharged' } },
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

export const F25_STAGE_ORDER = ['PREPARE', 'DESIGN', 'CONNECT', 'ENERGIZE', 'DISCHARGE', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f25StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
