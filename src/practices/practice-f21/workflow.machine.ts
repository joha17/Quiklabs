/**
 * Máquina de F21 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → campo terrestre → mapa del imán → superposición → B contra I → B contra N →
 * evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F21StageFlags } from './evidence';

export interface F21WorkflowContext {
  flags: Partial<F21StageFlags>;
}

export type F21WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F21StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F21WorkflowContext, k: keyof F21StageFlags) => !!ctx.flags[k];

export const practiceF21Machine = setup({
  types: { context: {} as F21WorkflowContext, events: {} as F21WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    earth: ({ context: c }) => f(c, 'earth'),
    map: ({ context: c }) => f(c, 'map'),
    superposition: ({ context: c }) => f(c, 'superposition'),
    coilI: ({ context: c }) => f(c, 'coilI'),
    coilN: ({ context: c }) => f(c, 'coilN'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF21',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'EARTH', guard: 'prepared' } },
        EARTH: { always: { target: 'MAP', guard: 'earth' } },
        MAP: { always: { target: 'SUPERPOSE', guard: 'map' } },
        SUPERPOSE: { always: { target: 'COIL_I', guard: 'superposition' } },
        COIL_I: { always: { target: 'COIL_N', guard: 'coilI' } },
        COIL_N: { always: { target: 'ANALYZE', guard: 'coilN' } },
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

export const F21_STAGE_ORDER = ['PREPARE', 'EARTH', 'MAP', 'SUPERPOSE', 'COIL_I', 'COIL_N', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f21StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
