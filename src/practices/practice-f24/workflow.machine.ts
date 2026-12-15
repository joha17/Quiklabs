/**
 * Máquina de F24 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (inspeccionar → montar la carga → girar → comparar → cerrar con el balance de
 * potencia → evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F24StageFlags } from './evidence';

export interface F24WorkflowContext {
  flags: Partial<F24StageFlags>;
}

export type F24WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F24StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F24WorkflowContext, k: keyof F24StageFlags) => !!ctx.flags[k];

export const practiceF24Machine = setup({
  types: { context: {} as F24WorkflowContext, events: {} as F24WorkflowEvent },
  guards: {
    inspected: ({ context: c }) => f(c, 'instrumentsInspected'),
    loaded: ({ context: c }) => f(c, 'setupReady'),
    spin: ({ context: c }) => f(c, 'spin'),
    compare: ({ context: c }) => f(c, 'compare'),
    closed: ({ context: c }) => f(c, 'energy') && f(c, 'stationClosed'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF24',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'LOAD', guard: 'inspected' } },
        LOAD: { always: { target: 'SPIN', guard: 'loaded' } },
        SPIN: { always: { target: 'COMPARE', guard: 'spin' } },
        COMPARE: { always: { target: 'CLOSE', guard: 'compare' } },
        CLOSE: { always: { target: 'ANALYZE', guard: 'closed' } },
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

export const F24_STAGE_ORDER = ['PREPARE', 'LOAD', 'SPIN', 'COMPARE', 'CLOSE', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f24StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
