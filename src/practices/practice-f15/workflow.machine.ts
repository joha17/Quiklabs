/**
 * Máquina de F15 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → calibrar la cuerda → pulso → ondas estacionarias → sonido → pulsaciones →
 * evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F15StageFlags } from './evidence';

export interface F15WorkflowContext {
  flags: Partial<F15StageFlags>;
}

export type F15WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F15StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F15WorkflowContext, k: keyof F15StageFlags) => !!ctx.flags[k];

export const practiceF15Machine = setup({
  types: { context: {} as F15WorkflowContext, events: {} as F15WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    calibrated: ({ context: c }) => f(c, 'calibrated'),
    pulse: ({ context: c }) => f(c, 'pulse'),
    standing: ({ context: c }) => f(c, 'standing'),
    sound: ({ context: c }) => f(c, 'sound'),
    beats: ({ context: c }) => f(c, 'beats'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF15',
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
        CALIBRATE: { always: { target: 'PULSE', guard: 'calibrated' } },
        PULSE: { always: { target: 'STANDING', guard: 'pulse' } },
        STANDING: { always: { target: 'SOUND', guard: 'standing' } },
        SOUND: { always: { target: 'BEATS', guard: 'sound' } },
        BEATS: { always: { target: 'ANALYZE', guard: 'beats' } },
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

export const F15_STAGE_ORDER = ['PREPARE', 'CALIBRATE', 'PULSE', 'STANDING', 'SOUND', 'BEATS', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f15StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
