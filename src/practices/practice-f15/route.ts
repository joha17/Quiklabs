/**
 * Ruta ideal de F15 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F15Command, F15DispatchResult } from '../../simulation/f15-world/commands';
import type { F15World } from '../../simulation/f15-world/types';
import { modeHzF15, stringMovingF15 } from '../../simulation/f15-world/world';
import { ROUTE_FORKS_F15, ROUTE_MODES_F15, ROUTE_PULSE_F15, ROUTE_TENSION_F15, ROUTE_TUBE_F15 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF15 {
  tension: string;
  mass: string;
  length: string;
  /** Pulso: posiciones de los sensores, llegadas a cada uno y reflejo en el sensor 2. */
  x1: string;
  x2: string;
  arrA: string;
  arrB: string;
  refl: string;
  /** Modos: frecuencia del generador y amplitudes en vientre y nodo. */
  drive: string[];
  anti: string[];
  node: string[];
  /** Sonido (fila por temperatura): termómetro, posiciones del micrófono y llegadas. */
  temp: string[];
  d1: string[];
  d2: string[];
  t1: string[];
  t2: string[];
  /** Pulsaciones: cada diapasón solo y dos máximos de la envolvente. */
  f1: string;
  f2: string;
  envA: string;
  envB: string;
}

export const emptyRouteIdsF15 = (): RouteIdsF15 => ({
  tension: '', mass: '', length: '', x1: '', x2: '', arrA: '', arrB: '', refl: '', drive: [], anti: [], node: [], temp: [], d1: [], d2: [], t1: [], t2: [], f1: '', f2: '', envA: '', envB: '',
});

export const INSPECT_F15 = [
  'exciter01', 'string01', 'support01', 'dyn01', 'ruler01', 'sens1', 'sens2', 'gauge01', 'balance01', 'spool01', 'generator01', 'logger01', 'tube01', 'speaker01', 'mic01', 'cap01',
  'thermo01', 'heater01', 'fork1', 'fork2', 'mic02', 'mallet01',
];

type Cmd = (c: F15Command) => F15DispatchResult;
type Run = (s: number) => void;

/** Espera a que se estabilicen los instrumentos (sensores, dinamómetro, balanza, termómetro, micrófonos). */
export function settle(w: () => F15World, run: Run) {
  const x = w();
  const until = () => Math.max(x.sensors.s1.settleUntil, x.sensors.s2.settleUntil, x.dyn.settleUntil, x.balance.settleUntil, x.thermo.settleUntil, x.mics.mic1.settleUntil, x.mics.mic2.settleUntil);
  for (let i = 0; i < 60 && w().timeS < until(); i++) run(0.1);
  run(0.2);
}

/** Apaga la cuerda con la mano si vibra (y el vibrador). */
export function quiet(w: () => F15World, cmd: Cmd) {
  if (w().exciter.on) cmd({ type: 'vibratorPower', on: false });
  if (stringMovingF15(w())) cmd({ type: 'muteString' });
}

/** Etapa 0 — montaje: soporte y extremo fijo, cuerda A floja, sensores (rango ±20 mm, calibrados con el bloque y en cero), dinamómetro en cero, balanza tarada. */
export function prepareRoute(w: () => F15World, cmd: Cmd, run: Run) {
  quiet(w, cmd);
  if (w().safety.block) {
    cmd({ type: 'mountString', on: true });
    cmd({ type: 'acknowledge' });
  }
  cmd({ type: 'secureSupport', on: true });
  if (!w().string.mounted || w().string.snapped || w().string.type !== 'A') {
    cmd({ type: 'setTension', n: 0 });
    cmd({ type: 'swapString', to: 'A' });
  }
  cmd({ type: 'setFarEnd', end: 'fixed' });
  cmd({ type: 'setTension', n: 0 });
  cmd({ type: 'setCap', on: false });
  cmd({ type: 'connectSensor', id: 's1', on: true });
  cmd({ type: 'connectSensor', id: 's2', on: true });
  cmd({ type: 'connectThermo', on: true });
  cmd({ type: 'connectMic', id: 'mic1', on: true });
  cmd({ type: 'connectMic', id: 'mic2', on: true });
  cmd({ type: 'tiltSensor', id: 's1', deg: 0 });
  cmd({ type: 'tiltSensor', id: 's2', deg: 0 });
  cmd({ type: 'setRange', idx: 1 });
  cmd({ type: 'setGain', gain: 'low' });
  settle(w, run);
  cmd({ type: 'zeroDynamometer' });
  cmd({ type: 'placeSample', on: false });
  cmd({ type: 'tareBalance' });
  // Sensor 1 sobre el asiento cercano del bloque; sensor 2 sobre el lejano.
  cmd({ type: 'moveSensor', id: 's1', xCm: 12 });
  cmd({ type: 'placeGauge', on: true, seat: 0 });
  cmd({ type: 'calibrateSensor', id: 's1' });
  cmd({ type: 'placeGauge', on: false });
  cmd({ type: 'moveSensor', id: 's2', xCm: 188 });
  cmd({ type: 'placeGauge', on: true, seat: 1 });
  cmd({ type: 'calibrateSensor', id: 's2' });
  cmd({ type: 'placeGauge', on: false });
  cmd({ type: 'zeroSensors' });
}

/** Etapa 1 — calibrar la cuerda: tensión de 20 N con el tensor, muestra de 1 m en la balanza y largo con la regla. */
export function calibrateRoute(w: () => F15World, cmd: Cmd, run: Run, ids: RouteIdsF15) {
  cmd({ type: 'setTension', n: ROUTE_TENSION_F15 });
  cmd({ type: 'placeSample', on: true });
  settle(w, run);
  ids.tension = cmd({ type: 'readTension' }).id ?? '';
  ids.mass = cmd({ type: 'readMass' }).id ?? '';
  cmd({ type: 'placeSample', on: false });
  ids.length = cmd({ type: 'readRuler', target: 'length', viewDeg: 0 }).id ?? '';
}

/** Etapa 2 — pulso: sensores a 60 y 140 cm, registro con disparo a 8 kHz, palanca de 6 mm; llegadas y reflejo. */
export function pulseRoute(w: () => F15World, cmd: Cmd, run: Run, ids: RouteIdsF15) {
  quiet(w, cmd);
  cmd({ type: 'moveSensor', id: 's1', xCm: ROUTE_PULSE_F15.s1Cm });
  cmd({ type: 'moveSensor', id: 's2', xCm: ROUTE_PULSE_F15.s2Cm });
  ids.x1 = cmd({ type: 'readRuler', target: 's1', viewDeg: 0 }).id ?? '';
  ids.x2 = cmd({ type: 'readRuler', target: 's2', viewDeg: 0 }).id ?? '';
  cmd({ type: 'setInput', input: 'string' });
  cmd({ type: 'setRate', hz: ROUTE_PULSE_F15.rateHz });
  cmd({ type: 'setTrigger', on: true });
  run(0.2);
  cmd({ type: 'flickExciter', mm: ROUTE_PULSE_F15.mm });
  run(0.15);
  if (w().recording !== null) cmd({ type: 'stopRecording' });
  ids.arrA = cmd({ type: 'readArrival', channel: 's1', n: 1 }).id ?? '';
  ids.arrB = cmd({ type: 'readArrival', channel: 's2', n: 1 }).id ?? '';
  ids.refl = cmd({ type: 'readArrival', channel: 's2', n: 2 }).id ?? '';
  cmd({ type: 'muteString' });
}

/** Etapa 3 — modos 3, 4 y 5: generador en la resonancia, sensor 1 en un vientre y sensor 2 en un nodo, registro y amplitudes. */
export function standingRoute(w: () => F15World, cmd: Cmd, run: Run, ids: RouteIdsF15) {
  quiet(w, cmd);
  cmd({ type: 'setTrigger', on: false });
  cmd({ type: 'setRate', hz: ROUTE_MODES_F15.rateHz });
  cmd({ type: 'setDriveAmp', mm: ROUTE_MODES_F15.ampMm });
  const L = w().params.L * 100;
  for (const n of ROUTE_MODES_F15.modes) {
    const lam = (2 * L) / n;
    // El operador afina el generador hasta la máxima amplitud (la resonancia verdadera, al 0,1 Hz).
    cmd({ type: 'setFrequency', hz: Math.round(modeHzF15(w(), n) * 10) / 10 });
    cmd({ type: 'moveSensor', id: 's1', xCm: Math.round((L - (3 * lam) / 4) * 10) / 10 });
    cmd({ type: 'moveSensor', id: 's2', xCm: Math.round((L - lam / 2) * 10) / 10 });
    if (!w().exciter.on) cmd({ type: 'vibratorPower', on: true });
    run(ROUTE_MODES_F15.waitS);
    cmd({ type: 'startRecording' });
    run(ROUTE_MODES_F15.recordS);
    cmd({ type: 'stopRecording' });
    ids.drive.push(cmd({ type: 'readDrive' }).id ?? '');
    ids.anti.push(cmd({ type: 'readAmplitude', channel: 's1' }).id ?? '');
    ids.node.push(cmd({ type: 'readAmplitude', channel: 's2' }).id ?? '');
  }
  cmd({ type: 'vibratorPower', on: false });
  run(1);
  cmd({ type: 'muteString' });
}

/** Una fila del tubo: termómetro, clic con el micrófono a 40 cm y a 120 cm (disparo a 16 kHz). */
function soundRow(w: () => F15World, cmd: Cmd, run: Run, ids: RouteIdsF15) {
  ids.temp.push(cmd({ type: 'readTemperature' }).id ?? '');
  const shot = (cm: number, d: string[], t: string[]) => {
    cmd({ type: 'moveMic', cm });
    run(0.2);
    cmd({ type: 'firePulse' });
    run(0.1);
    if (w().recording !== null) cmd({ type: 'stopRecording' });
    d.push(cmd({ type: 'readRuler', target: 'mic', viewDeg: 0 }).id ?? '');
    t.push(cmd({ type: 'readArrival', channel: 'm1', n: 1 }).id ?? '');
  };
  shot(ROUTE_TUBE_F15.micA, ids.d1, ids.t1);
  shot(ROUTE_TUBE_F15.micB, ids.d2, ids.t2);
}

/** Etapa 4 — sonido: retardo del clic entre dos posiciones del micrófono a la temperatura de la sala y con el aire calentado. */
export function soundRoute(w: () => F15World, cmd: Cmd, run: Run, ids: RouteIdsF15) {
  quiet(w, cmd);
  cmd({ type: 'setCap', on: false });
  cmd({ type: 'moveSpeaker', cm: 0 });
  cmd({ type: 'setInput', input: 'tube' });
  cmd({ type: 'setRate', hz: ROUTE_TUBE_F15.rateHz });
  cmd({ type: 'setGain', gain: 'low' });
  cmd({ type: 'setTrigger', on: true });
  settle(w, run);
  soundRow(w, cmd, run, ids);
  const target = Math.min(w().params.thermo.maxC, w().tube.roomC + ROUTE_TUBE_F15.heatC);
  cmd({ type: 'setSetpoint', c: target });
  cmd({ type: 'heaterPower', on: true });
  // Espera a que el aire llegue a la consigna (constante de calentamiento ×6).
  run(Math.ceil(6 * w().params.thermo.tauHeatS));
  soundRow(w, cmd, run, ids);
  cmd({ type: 'heaterPower', on: false });
  cmd({ type: 'setTrigger', on: false });
}

/** Un registro de los diapasones: golpear los indicados, registrar `s` segundos, callarlos. */
function forksRun(cmd: Cmd, run: Run, forks: Array<'fork1' | 'fork2'>, s: number) {
  for (const id of forks) cmd({ type: 'strikeFork', id, strength: 1 });
  run(0.1);
  cmd({ type: 'startRecording' });
  run(s);
  cmd({ type: 'stopRecording' });
}

/** Etapa 5 — pulsaciones: jinete a 5 mm; cada diapasón solo (frecuencia) y los dos juntos (máximos 1 y 9 de la envolvente). */
export function beatsRoute(w: () => F15World, cmd: Cmd, run: Run, ids: RouteIdsF15) {
  cmd({ type: 'setInput', input: 'forks' });
  cmd({ type: 'setTrigger', on: false });
  cmd({ type: 'setRate', hz: ROUTE_FORKS_F15.rateHz });
  cmd({ type: 'setRider', mm: ROUTE_FORKS_F15.riderMm });
  cmd({ type: 'dampFork', id: 'fork1' });
  cmd({ type: 'dampFork', id: 'fork2' });
  settle(w, run);
  forksRun(cmd, run, ['fork1'], ROUTE_FORKS_F15.soloS);
  ids.f1 = cmd({ type: 'readFrequency' }).id ?? '';
  cmd({ type: 'dampFork', id: 'fork1' });
  forksRun(cmd, run, ['fork2'], ROUTE_FORKS_F15.soloS);
  ids.f2 = cmd({ type: 'readFrequency' }).id ?? '';
  cmd({ type: 'dampFork', id: 'fork2' });
  forksRun(cmd, run, ['fork1', 'fork2'], ROUTE_FORKS_F15.beatS);
  ids.envA = cmd({ type: 'readEnvelope', n: ROUTE_FORKS_F15.maxA }).id ?? '';
  ids.envB = cmd({ type: 'readEnvelope', n: ROUTE_FORKS_F15.maxB }).id ?? '';
  cmd({ type: 'dampFork', id: 'fork1' });
  cmd({ type: 'dampFork', id: 'fork2' });
}

/** Cierre: vibrador y calefactor apagados, cuerda quieta y destensada, diapasones callados, bloque fuera. */
export function closeRoute(w: () => F15World, cmd: Cmd, run: Run) {
  if (w().recording !== null) cmd({ type: 'stopRecording' });
  quiet(w, cmd);
  if (w().safety.block) {
    cmd({ type: 'mountString', on: true });
    cmd({ type: 'acknowledge' });
  }
  cmd({ type: 'heaterPower', on: false });
  cmd({ type: 'dampFork', id: 'fork1' });
  cmd({ type: 'dampFork', id: 'fork2' });
  cmd({ type: 'placeGauge', on: false });
  cmd({ type: 'setTension', n: 0 });
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; montaje; calibración de la cuerda (20 N); pulso con reflejo; modos 3, 4 y 5;
 * retardo del clic a dos temperaturas; pulsaciones de 440 y 444 Hz; cierre seguro.
 */
export function idealRouteCommandsF15(w: () => F15World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF15 {
  const ids = emptyRouteIdsF15();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F15) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  calibrateRoute(w, cmd, run, ids);
  pulseRoute(w, cmd, run, ids);
  standingRoute(w, cmd, run, ids);
  soundRoute(w, cmd, run, ids);
  beatsRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
