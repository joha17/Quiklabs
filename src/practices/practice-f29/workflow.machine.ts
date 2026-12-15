/**
 * Máquina de F29 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → alinear → reflejar → refractar → formar imágenes → analizar → informe).
 */
import { assign, setup } from 'xstate';
import type { F29StageFlags } from './evidence';

export interface F29WorkflowContext {
  flags: Partial<F29StageFlags>;
}

export type F29WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F29StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F29WorkflowContext, k: keyof F29StageFlags) => !!ctx.flags[k];

export const practiceF29Machine = setup({
  types: { context: {} as F29WorkflowContext, events: {} as F29WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'ppeReady') && f(c, 'instrumentsInspected'),
    aligned: ({ context: c }) => f(c, 'aligned'),
    reflected: ({ context: c }) => f(c, 'reflected'),
    refracted: ({ context: c }) => f(c, 'refracted'),
    images: ({ context: c }) => f(c, 'images'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF29',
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
        ALIGN: { always: { target: 'REFLECT', guard: 'aligned' } },
        REFLECT: { always: { target: 'REFRACT', guard: 'reflected' } },
        REFRACT: { always: { target: 'IMAGES', guard: 'refracted' } },
        IMAGES: { always: { target: 'ANALYZE', guard: 'images' } },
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

export const F29_STAGE_ORDER = ['PREPARE', 'ALIGN', 'REFLECT', 'REFRACT', 'IMAGES', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f29StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
