/**
 * Estados de la exploración: la vista (cargando, lista, sin contexto, con error) y el proceso (sin proceso, en pausa,
 * en marcha). Son paralelos: se puede cambiar de vista con un proceso en pausa. Aquí no se guarda ningún dato científico.
 */
import { setup } from 'xstate';

export type ViewPhase = 'loading' | 'ready' | 'lost' | 'error';
export type ProcessPhase = 'BROWSING' | 'PROCESS_PAUSED' | 'PROCESS_PLAYING';
export type NavEvent =
  | { type: 'LOAD' } | { type: 'READY' } | { type: 'FAIL' } | { type: 'LOST' } | { type: 'RECOVERED' }
  | { type: 'OPEN_PROCESS' } | { type: 'RESUME_PROCESS' } | { type: 'PLAY' } | { type: 'PAUSE' } | { type: 'FINISH' } | { type: 'CLOSE_PROCESS' };

export const navigationMachine = setup({ types: { events: {} as NavEvent } }).createMachine({
  id: 'atlas',
  type: 'parallel',
  states: {
    view: {
      initial: 'loading',
      on: { LOAD: '.loading', LOST: '.lost' },
      states: {
        loading: { on: { READY: 'ready', FAIL: 'error' } },
        ready: { on: { FAIL: 'error' } },
        lost: { on: { RECOVERED: 'ready' } },
        error: {},
      },
    },
    process: {
      initial: 'BROWSING',
      // Abrir un proceso lo pone en marcha; retomarlo de lo guardado lo deja en pausa.
      on: { OPEN_PROCESS: '.PROCESS_PLAYING', RESUME_PROCESS: '.PROCESS_PAUSED', CLOSE_PROCESS: '.BROWSING' },
      states: {
        BROWSING: {},
        PROCESS_PAUSED: { on: { PLAY: 'PROCESS_PLAYING' } },
        PROCESS_PLAYING: { on: { PAUSE: 'PROCESS_PAUSED', FINISH: 'PROCESS_PAUSED', LOST: 'PROCESS_PAUSED', FAIL: 'PROCESS_PAUSED' } },
      },
    },
  },
});
