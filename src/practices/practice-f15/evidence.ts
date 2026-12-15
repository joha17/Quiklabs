/**
 * Evidencia de F15 (§5): predicados físicos fijados desde el estado (`stage:*`). Las etapas experimentales quedan
 * fijadas una vez cumplidas: apagar el vibrador o el calefactor no borra lo que ya se midió. Nunca hay un evento
 * «Siguiente». Toda lectura que cuenta tiene `trialId` e `instrumentId` desde su creación.
 */
import type { F15World } from '../../simulation/f15-world/types';
import { answered, answeredCountF15, isNum, CALC_FIELDS_F15, CALC_WITH_U_F15, type F15Notebook } from './notebook';
import { beatsSetF15, modeSetF15, pulseRunsF15, soundTempsF15, validMasses, validRulers, validTensions } from './expected-results';

export interface F15StageFlags {
  ppeReady: boolean;
  instrumentsInspected: boolean;
  setupReady: boolean;
  /** Etapa 1: calibrar la cuerda (T, μ y L). */
  calibrated: boolean;
  /** Etapa 2: pulso con llegadas a los dos sensores y su reflejo. */
  pulse: boolean;
  /** Etapa 3: tres modos estacionarios. */
  standing: boolean;
  /** Etapa 4: c a dos temperaturas del aire. */
  sound: boolean;
  /** Etapa 5: pulsaciones de dos diapasones distintos. */
  beats: boolean;
  tables: boolean;
  calculations: boolean;
  contrast: boolean;
  stationClosed: boolean;
  reflection: boolean;
}

const LATCHED: Array<keyof F15StageFlags> = ['ppeReady', 'instrumentsInspected', 'setupReady', 'calibrated', 'pulse', 'standing', 'sound', 'beats', 'stationClosed'];

export const INSPECT_REQUIRED_F15 = [
  'exciter01', 'string01', 'support01', 'dyn01', 'ruler01', 'sens1', 'sens2', 'gauge01', 'balance01', 'spool01', 'generator01', 'logger01', 'tube01', 'speaker01', 'mic01', 'cap01',
  'thermo01', 'heater01', 'fork1', 'fork2', 'mic02', 'mallet01',
];

export function f15StageEvidence(w: F15World, nb: F15Notebook): F15StageFlags {
  const f = currentEvidenceF15(w, nb);
  for (const k of LATCHED) {
    if (f[k]) w.evidence[`stage:${k}`] ??= w.timeS;
    else if (w.evidence[`stage:${k}`] !== undefined) f[k] = true;
  }
  return f;
}

function currentEvidenceF15(w: F15World, nb: F15Notebook): F15StageFlags {
  const ins = (t: string) => !!w.evidence[`inspected:${t}`];
  const s = w.sensors;
  const C = nb.calc;
  const be = beatsSetF15(w);
  return {
    ppeReady: w.ppe,
    instrumentsInspected: INSPECT_REQUIRED_F15.every(ins),
    // Montaje: soporte asegurado, cuerda montada, sensores conectados, calibrados y en cero, bloque retirado, dinamómetro en cero, balanza tarada.
    setupReady: w.support.secured && w.string.mounted && !w.string.snapped && s.s1.connected && s.s2.connected && !!w.evidence['cal:s1'] && !!w.evidence['cal:s2']
      && !!w.evidence.sensorsZeroed && !w.gaugeIn && !!w.evidence.dynZeroed && !!w.evidence.balanceTared,
    calibrated: validTensions(w).length >= 1 && validMasses(w).length >= 1 && validRulers(w, 'length').length >= 1,
    pulse: pulseRunsF15(w).length >= 1,
    standing: modeSetF15(w).length >= 3,
    sound: soundTempsF15(w).length >= 2,
    beats: be.fork1 && be.fork2 && be.envelope,
    tables: !!nb.calib.tId && !!nb.calib.mId && !!nb.calib.lId && isNum(nb.calib.mu) && !!nb.pulse.aId && !!nb.pulse.bId && !!nb.pulse.rId && isNum(nb.pulse.v)
      && nb.standRows.filter((r) => r.fId && r.aId && isNum(r.v)).length >= 3 && nb.soundRows.filter((r) => r.t1Id && r.t2Id && isNum(r.c)).length >= 2
      && !!nb.beats.aId && !!nb.beats.bId && isNum(nb.beats.fBeat),
    calculations: CALC_FIELDS_F15.every((k) => isNum(C[k].value)) && CALC_WITH_U_F15.every((k) => isNum(C[k].uncertainty)),
    contrast: answered(nb.contrastText) && !!nb.mcq1 && !!nb.mcq2,
    stationClosed: !!w.evidence.stationClosed,
    reflection: answeredCountF15(nb) >= 3 && answered(nb.closure),
  };
}
