/**
 * Máquina de F22 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → calibrar B y L → F contra I → F contra L → F contra B → varilla en ángulo →
 * espira → evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F22StageFlags } from './evidence';

export interface F22WorkflowContext {
  flags: Partial<F22StageFlags>;
}

export type F22WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F22StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F22WorkflowContext, k: keyof F22StageFlags) => !!ctx.flags[k];

export const practiceF22Machine = setup({
  types: { context: {} as F22WorkflowContext, events: {} as F22WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    calibrated: ({ context: c }) => f(c, 'calibrated'),
    current: ({ context: c }) => f(c, 'current'),
    length: ({ context: c }) => f(c, 'length'),
    field: ({ context: c }) => f(c, 'field'),
    angle: ({ context: c }) => f(c, 'angle'),
    torque: ({ context: c }) => f(c, 'torque'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF22',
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
        CALIBRATE: { always: { target: 'CURRENT', guard: 'calibrated' } },
        CURRENT: { always: { target: 'LENGTH', guard: 'current' } },
        LENGTH: { always: { target: 'FIELD', guard: 'length' } },
        FIELD: { always: { target: 'ANGLE', guard: 'field' } },
        ANGLE: { always: { target: 'TORQUE', guard: 'angle' } },
        TORQUE: { always: { target: 'ANALYZE', guard: 'torque' } },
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

export const F22_STAGE_ORDER = ['PREPARE', 'CALIBRATE', 'CURRENT', 'LENGTH', 'FIELD', 'ANGLE', 'TORQUE', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f22StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
