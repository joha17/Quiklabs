/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f15fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF15 } from '../../simulation/f15-world/world';

export type F15Scenario = (typeof SF15)[keyof typeof SF15];
export const F15_SCENARIOS: F15Scenario[] = Object.values(SF15);

export interface SimulatedErrorF15 {
  id: string;
  group: 'EXPERIMENTAL' | 'INSTRUMENTATION';
  trigger: string;
  effect: string;
  evidenceKey: string;
  feedbackKey: string;
  recoverable: boolean;
  fixture: string;
  safety?: boolean;
}

const e = (n: number, group: SimulatedErrorF15['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF15 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F15-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f15fb.${id}`, recoverable, fixture: `f15-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F15: SimulatedErrorF15[] = [
  // 20 errores experimentales específicos
  e(1, 'EXPERIMENTAL', 'err', 'excitar la cuerda con menos de 5 N en el tensor', 'la cuerda floja propaga lento y deforma el pulso: v y los modos no corresponden a √(T/μ)'),
  e(2, 'EXPERIMENTAL', 'nb', 'usar la μ nominal de la otra cuerda en lugar de la medida', 'la rapidez predicha no corresponde a la cuerda montada'),
  e(3, 'EXPERIMENTAL', 'err', 'puntear la cuerda justo en un nodo (centro o tercios)', 'el modo que tiene nodo allí queda sin excitar'),
  e(4, 'EXPERIMENTAL', 'err', 'girar el tensor o cambiar el extremo con la cuerda vibrando', 'la frontera y la rapidez cambian a mitad del ensayo y el pulso se deforma'),
  e(5, 'EXPERIMENTAL', 'nb', 'interpretar el reflejo invertido como una onda distinta (polaridad equivocada)', 'la condición de frontera queda mal descrita'),
  e(6, 'EXPERIMENTAL', 'nb', 'tomar como λ la distancia entre dos nodos vecinos sin el factor 2', 'λ y v quedan divididas por dos'),
  e(7, 'EXPERIMENTAL', 'err', 'poner el micrófono a menos de 12 cm del altavoz', 'el clic satura el micrófono (clipped) y la llegada se corre'),
  e(8, 'EXPERIMENTAL', 'nb', 'predecir c con 20 °C sin leer el termómetro', 'la c predicha no corresponde al aire del ensayo'),
  e(9, 'EXPERIMENTAL', 'nb', 'creer que golpear más fuerte cambia la frecuencia', 'se confunde amplitud con frecuencia'),
  e(10, 'EXPERIMENTAL', 'err', 'registrar dos diapasones iguales (jinete al tope)', 'no hay pulsaciones: la envolvente no late y no se puede medir f_p'),
  e(11, 'EXPERIMENTAL', 'nb', 'calcular f_p como la suma de las frecuencias', 'f_p sale cientos de veces mayor'),
  e(12, 'EXPERIMENTAL', 'err', 'registrar los diapasones por debajo de la frecuencia de Nyquist', 'la frecuencia observada es un alias'),
  e(13, 'EXPERIMENTAL', 'err', 'sacar el micrófono fuera del tubo', 'la señal mezcla el clic con el ruido de la sala y pierde el eco'),
  e(14, 'EXPERIMENTAL', 'err', 'medir con la tapa puesta en el extremo lejano', 'el eco vuelve derecho y se confunde con el pulso directo'),
  e(15, 'EXPERIMENTAL', 'err', 'excitar otra vez sin apagar la vibración anterior', 'el nuevo pulso se superpone con el transitorio anterior'),
  e(16, 'EXPERIMENTAL', 'nb', 'mover el altavoz entre los dos retardos de una fila', 'la distancia fuente–micrófono cambia y Δd no es la de la regla'),
  e(17, 'EXPERIMENTAL', 'nb', 'usar c/2L (fórmula de la cuerda) para el tubo tapado', 'la frecuencia fundamental sale el doble'),
  e(18, 'EXPERIMENTAL', 'nb', 'creer que el aire del tubo se mueve transversalmente', 'se confunden las ondas longitudinales con las transversales'),
  e(19, 'EXPERIMENTAL', 'nb', 'ignorar el amortiguamiento al comparar la energía entre máximos', 'la energía predicha queda alta (cociente ≈ 1)'),
  e(20, 'EXPERIMENTAL', 'err', 'registrar el pulso o el clic sin disparo', 'no hay origen de tiempo: el retardo no se puede medir'),
  // 20 errores de instrumentación, registro o montaje
  e(21, 'INSTRUMENTATION', 'err', 'leer el dinamómetro o la balanza sin cero ni tara', 'cada lectura incorpora el sesgo de origen'),
  e(22, 'INSTRUMENTATION', 'err', 'dejar los sensores en ±10 mm o el micrófono en alta ganancia', 'la señal satura (clipped) y el máximo queda recortado'),
  e(23, 'INSTRUMENTATION', 'err', 'leer un sensor, el micrófono o el termómetro sin conector', 'no hay señal: la etapa no se acredita'),
  e(24, 'INSTRUMENTATION', 'err', 'registrar el pulso o el clic por debajo de 4 kHz', 'el pulso queda entre muestras y la llegada pierde resolución'),
  e(25, 'INSTRUMENTATION', 'err', 'dejar el bloque patrón bajo un sensor durante un registro', 'el sensor ve el bloque y no la cuerda'),
  e(26, 'INSTRUMENTATION', 'err', 'girar el cabezal respecto de la vertical', 'mide la proyección y / cos α'),
  e(27, 'INSTRUMENTATION', 'err', 'usar los sensores sin calibrarlos con el bloque patrón', 'las amplitudes quedan multiplicadas por su factor de escala'),
  e(28, 'INSTRUMENTATION', 'err', 'dejar el poste del tensor sin trabar', 'la reacción lo corre y la tensión cae durante el ensayo'),
  e(29, 'INSTRUMENTATION', 'err', 'leer la regla de costado', 'error de paralaje en la posición'),
  e(30, 'INSTRUMENTATION', 'err', 'leer antes de que el instrumento se estabilice o con el transitorio vivo', 'valor transitorio tomado como estacionario'),
  e(31, 'INSTRUMENTATION', 'nb', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  e(32, 'INSTRUMENTATION', 'err', 'cambiar la configuración del registrador o el generador durante un registro', 'el registro mezcla dos condiciones'),
  e(33, 'INSTRUMENTATION', 'nb', 'lecturas de otro ensayo en la misma fila (registros, posiciones o temperaturas distintos)', 'datos incompatibles con el montaje'),
  e(34, 'INSTRUMENTATION', 'nb', 'conversión g → kg, cm → m, ms → s o similar errónea', 'resultado en escala incorrecta'),
  e(35, 'INSTRUMENTATION', 'nb', 'Δt redondeado al milisegundo antes de usarlo', 'sesgo por truncamiento'),
  e(36, 'INSTRUMENTATION', 'nb', 'Δt o v con el signo cambiado o los sensores intercambiados', 'resultado incompatible con la dirección real de propagación'),
  e(37, 'INSTRUMENTATION', 'nb', 'menos de tres modos o de dos temperaturas válidas', 'tendencia y repetibilidad no sustentadas'),
  e(38, 'INSTRUMENTATION', 'nb', 'u escrita menor que la tipo B de los instrumentos', 'intervalo subestimado'),
  e(39, 'INSTRUMENTATION', 'err', 'seguir midiendo después de que la cuerda golpeó un cabezal', 'el sensor quedó corrido: el modelo del ensayo ya no describe la señal'),
  e(40, 'INSTRUMENTATION', 'err', 'desmontar la cuerda o el soporte, o cerrar el puesto, con el vibrador encendido o la cuerda vibrando', 'queda energía en el sistema: el desmontaje se rechaza', true, true),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f15fb.Exx`. */
export const errKeyF15 = (x: SimulatedErrorF15) => x.evidenceKey.replace(/^(err|nb):/, '');
