/**
 * Máquina de F17 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → calibrar la sonda → medir Coulomb → superposición → mapa de equipotenciales →
 * evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F17StageFlags } from './evidence';

export interface F17WorkflowContext {
  flags: Partial<F17StageFlags>;
}

export type F17WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F17StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F17WorkflowContext, k: keyof F17StageFlags) => !!ctx.flags[k];

export const practiceF17Machine = setup({
  types: { context: {} as F17WorkflowContext, events: {} as F17WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    calibrated: ({ context: c }) => f(c, 'calibrated'),
    coulomb: ({ context: c }) => f(c, 'coulomb'),
    superposition: ({ context: c }) => f(c, 'superposition'),
    map: ({ context: c }) => f(c, 'map'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF17',
  initial: 'INTRO',
  context: { flags: {} },
  states: {
    INTRO: { on: { START: 'PPE_CHECK' } },
    PPE_CHECK: { on: { PPE_CONFIRMED: 'LAB' } },
    LAB: {
      initial: 'PREPARE',
      on: { EVIDENCE: { actions: 'storeFlags' }, SUBMIT: 'SUBMISSION' },
      states: {
        PREPARE: { always: { target: 'CALIBRATE', guard: 'prepared' } },
        CALIBRATE: { always: { target: 'COULOMB', guard: 'calibrated' } },
        COULOMB: { always: { target: 'SUPERPOSITION', guard: 'coulomb' } },
        SUPERPOSITION: { always: { target: 'MAP', guard: 'superposition' } },
        MAP: { always: { target: 'ANALYZE', guard: 'map' } },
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

export const F17_STAGE_ORDER = ['PREPARE', 'CALIBRATE', 'COULOMB', 'SUPERPOSITION', 'MAP', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f17StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
