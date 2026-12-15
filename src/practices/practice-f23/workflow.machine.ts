/**
 * Máquina de F23 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → orientación → circuito → movimiento → comparación → Lenz y cierre →
 * analizar → informe).
 */
import { assign, setup } from 'xstate';
import type { F23StageFlags } from './evidence';

export interface F23WorkflowContext {
  flags: Partial<F23StageFlags>;
}

export type F23WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F23StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F23WorkflowContext, k: keyof F23StageFlags) => !!ctx.flags[k];

export const practiceF23Machine = setup({
  types: { context: {} as F23WorkflowContext, events: {} as F23WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected'),
    orientation: ({ context: c }) => f(c, 'orientation'),
    circuit: ({ context: c }) => f(c, 'circuit'),
    motion: ({ context: c }) => f(c, 'motion'),
    comparison: ({ context: c }) => f(c, 'comparison'),
    lenz: ({ context: c }) => f(c, 'lenz'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF23',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'ORIENT', guard: 'prepared' } },
        ORIENT: { always: { target: 'CIRCUIT', guard: 'orientation' } },
        CIRCUIT: { always: { target: 'MOTION', guard: 'circuit' } },
        MOTION: { always: { target: 'COMPARE', guard: 'motion' } },
        COMPARE: { always: { target: 'LENZ', guard: 'comparison' } },
        LENZ: { always: { target: 'ANALYZE', guard: 'lenz' } },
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

export const F23_STAGE_ORDER = ['PREPARE', 'ORIENT', 'CIRCUIT', 'MOTION', 'COMPARE', 'LENZ', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f23StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
