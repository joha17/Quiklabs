/**
 * Máquina de F19 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → examinar conexiones → construir el circuito → curva de un resistor →
 * comparar con otro resistor y la lámpara → evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F19StageFlags } from './evidence';

export interface F19WorkflowContext {
  flags: Partial<F19StageFlags>;
}

export type F19WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F19StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F19WorkflowContext, k: keyof F19StageFlags) => !!ctx.flags[k];

export const practiceF19Machine = setup({
  types: { context: {} as F19WorkflowContext, events: {} as F19WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    examined: ({ context: c }) => f(c, 'examined'),
    built: ({ context: c }) => f(c, 'built'),
    curve: ({ context: c }) => f(c, 'curve'),
    compare: ({ context: c }) => f(c, 'compare'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF19',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'EXAMINE', guard: 'prepared' } },
        EXAMINE: { always: { target: 'BUILD', guard: 'examined' } },
        BUILD: { always: { target: 'CURVE', guard: 'built' } },
        CURVE: { always: { target: 'COMPARE', guard: 'curve' } },
        COMPARE: { always: { target: 'ANALYZE', guard: 'compare' } },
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

export const F19_STAGE_ORDER = ['PREPARE', 'EXAMINE', 'BUILD', 'CURVE', 'COMPARE', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f19StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
