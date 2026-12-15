/**
 * Máquina de F27 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → predecir → montar → barrido → transitorio → permutación y cierre → evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F27StageFlags } from './evidence';

export interface F27WorkflowContext {
  flags: Partial<F27StageFlags>;
}

export type F27WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F27StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F27WorkflowContext, k: keyof F27StageFlags) => !!ctx.flags[k];

export const practiceF27Machine = setup({
  types: { context: {} as F27WorkflowContext, events: {} as F27WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    predicted: ({ context: c }) => f(c, 'predicted'),
    built: ({ context: c }) => f(c, 'built'),
    swept: ({ context: c }) => f(c, 'swept'),
    transient: ({ context: c }) => f(c, 'transient'),
    swapped: ({ context: c }) => f(c, 'swapped'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF27',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'PREDICT', guard: 'prepared' } },
        PREDICT: { always: { target: 'BUILD', guard: 'predicted' } },
        BUILD: { always: { target: 'SWEEP', guard: 'built' } },
        SWEEP: { always: { target: 'TRANSIENT', guard: 'swept' } },
        TRANSIENT: { always: { target: 'SWAP', guard: 'transient' } },
        SWAP: { always: { target: 'ANALYZE', guard: 'swapped' } },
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

export const F27_STAGE_ORDER = ['PREPARE', 'PREDICT', 'BUILD', 'SWEEP', 'TRANSIENT', 'SWAP', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f27StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
