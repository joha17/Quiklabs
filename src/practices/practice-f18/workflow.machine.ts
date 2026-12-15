/**
 * Máquina de F18 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → componentes → armar → carga → descarga → dieléctrico → evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F18StageFlags } from './evidence';

export interface F18WorkflowContext {
  flags: Partial<F18StageFlags>;
}

export type F18WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F18StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F18WorkflowContext, k: keyof F18StageFlags) => !!ctx.flags[k];

export const practiceF18Machine = setup({
  types: { context: {} as F18WorkflowContext, events: {} as F18WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    components: ({ context: c }) => f(c, 'components'),
    built: ({ context: c }) => f(c, 'built'),
    charged: ({ context: c }) => f(c, 'charged'),
    discharged: ({ context: c }) => f(c, 'discharged'),
    dielectric: ({ context: c }) => f(c, 'dielectric'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF18',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'COMPONENTS', guard: 'prepared' } },
        COMPONENTS: { always: { target: 'BUILD', guard: 'components' } },
        BUILD: { always: { target: 'CHARGE', guard: 'built' } },
        CHARGE: { always: { target: 'DISCHARGE', guard: 'charged' } },
        DISCHARGE: { always: { target: 'DIELECTRIC', guard: 'discharged' } },
        DIELECTRIC: { always: { target: 'ANALYZE', guard: 'dielectric' } },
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

export const F18_STAGE_ORDER = ['PREPARE', 'COMPONENTS', 'BUILD', 'CHARGE', 'DISCHARGE', 'DIELECTRIC', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f18StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
