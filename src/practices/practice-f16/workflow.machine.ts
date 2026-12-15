/**
 * Máquina de F16 (§5) con XState v5. Avanza por EVIDENCIA, nunca por un botón «Siguiente»: las transiciones `always`
 * encadenan las etapas cumplidas (preparar → calibrar sondas y calorímetro → mezcla → equilibrio con dos metales →
 * conducción en dos barras → evaluar → informe).
 */
import { assign, setup } from 'xstate';
import type { F16StageFlags } from './evidence';

export interface F16WorkflowContext {
  flags: Partial<F16StageFlags>;
}

export type F16WorkflowEvent =
  | { type: 'START' }
  | { type: 'PPE_CONFIRMED' }
  | { type: 'EVIDENCE'; flags: F16StageFlags }
  | { type: 'SUBMIT' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL' };

const f = (ctx: F16WorkflowContext, k: keyof F16StageFlags) => !!ctx.flags[k];

export const practiceF16Machine = setup({
  types: { context: {} as F16WorkflowContext, events: {} as F16WorkflowEvent },
  guards: {
    prepared: ({ context: c }) => f(c, 'instrumentsInspected') && f(c, 'setupReady'),
    calibrated: ({ context: c }) => f(c, 'calibrated'),
    mix: ({ context: c }) => f(c, 'mix'),
    equilibrium: ({ context: c }) => f(c, 'equilibrium'),
    conduction: ({ context: c }) => f(c, 'conduction'),
    evaluate: ({ context: c }) => f(c, 'tables') && f(c, 'calculations') && f(c, 'contrast') && f(c, 'stationClosed'),
    report: ({ context: c }) => f(c, 'reflection'),
  },
  actions: {
    storeFlags: assign({ flags: ({ event }) => (event.type === 'EVIDENCE' ? event.flags : {}) }),
  },
}).createMachine({
  id: 'practiceF16',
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
        CALIBRATE: { always: { target: 'MIX', guard: 'calibrated' } },
        MIX: { always: { target: 'EQUILIBRIUM', guard: 'mix' } },
        EQUILIBRIUM: { always: { target: 'CONDUCTION', guard: 'equilibrium' } },
        CONDUCTION: { always: { target: 'ANALYZE', guard: 'conduction' } },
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

export const F16_STAGE_ORDER = ['PREPARE', 'CALIBRATE', 'MIX', 'EQUILIBRIUM', 'CONDUCTION', 'ANALYZE', 'REPORT', 'COMPLETE'] as const;

export function f16StageName(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'LAB' in value) return String((value as { LAB: string }).LAB);
  return 'INTRO';
}
