/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f26fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF26 } from '../../simulation/f26-world/world';

export type F26Scenario = (typeof SF26)[keyof typeof SF26];
export const F26_SCENARIOS: F26Scenario[] = Object.values(SF26);

export interface SimulatedErrorF26 {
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

const e = (n: number, group: SimulatedErrorF26['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF26 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F26-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f26fb.${id}`, recoverable, fixture: `f26-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F26: SimulatedErrorF26[] = [
  // Errores generales de instrumentación, registro y montaje (§9, E01–E20)
  e(1, 'INSTRUMENTATION', 'err', 'pedir un registro al osciloscopio apagado o una lectura al multímetro apagado', 'no hay lecturas nuevas: el instrumento no tiene alimentación'),
  e(2, 'INSTRUMENTATION', 'err', 'registrar o leer con la punta, su masa o la pinza de corriente fuera de su borne', 'el canal queda abierto: no hay señal válida'),
  e(3, 'INSTRUMENTATION', 'err', 'medir la resistencia de la bobina sin anular las puntas (REL)', 'la lectura suma la resistencia de las puntas: offset en R'),
  e(4, 'INSTRUMENTATION', 'err', 'registrar con la flecha de la pinza contra el sentido de la corriente', 'la corriente sale con el signo cambiado'),
  e(5, 'INSTRUMENTATION', 'err', 'registrar con una escala de V/div demasiado chica', 'la señal se recorta (saturación señalizada)'),
  e(6, 'INSTRUMENTATION', 'err', 'leer el multímetro antes de que se estabilice o mientras la tensión cambia', 'se toma un transitorio como valor estacionario'),
  e(7, 'INSTRUMENTATION', 'err', 'cambiar escalas, disparo o sondas durante un registro', 'el registro mezcla dos configuraciones: lectura y metadatos inconsistentes'),
  e(8, 'INSTRUMENTATION', 'nb', 'escribir un resultado sin su unidad', 'la libreta queda incompleta'),
  e(9, 'INSTRUMENTATION', 'nb', 'escribir un valor con el prefijo SI equivocado (mH ↔ H, ms ↔ s, mJ ↔ J, mA ↔ A)', 'el cálculo difiere de la lectura en SI'),
  e(10, 'EXPERIMENTAL', 'nb', 'registrar menos de tres ensayos', 'la repetibilidad no se puede estimar'),
  e(11, 'INSTRUMENTATION', 'nb', 'usar en una fila lecturas de registros o montajes distintos', 'la fila mezcla ensayos y se rechaza'),
  e(12, 'INSTRUMENTATION', 'nb', 'repetir la misma lectura en dos ensayos', 'la cinta no tiene un muestreo nuevo para el segundo ensayo'),
  e(13, 'EXPERIMENTAL', 'err', 'soltar una pieza en el aire', 'la pieza cae a la mesada'),
  e(14, 'EXPERIMENTAL', 'err', 'tirar de la bobina con los tornillos apretados', 'el gesto no avanza: los tornillos conservan la pieza'),
  e(15, 'EXPERIMENTAL', 'err', 'empujar una pieza a través de la mesada', 'el movimiento se detiene en el contacto'),
  e(16, 'EXPERIMENTAL', 'err', 'enchufar una pieza en un zócalo ocupado', 'el encaje se rechaza'),
  e(17, 'EXPERIMENTAL', 'err', 'dejar caer una pieza desde muy alto', 'la pieza se golpea y se daña'),
  e(18, 'EXPERIMENTAL', 'err', 'tocar o retirar piezas del tablero energizado o un capacitor con más de 2 V', 'el enclavamiento lo impide y queda registrado', true, true),
  e(19, 'EXPERIMENTAL', 'err', 'cerrar el puesto con la fuente encendida, S1 cerrado, corriente en la bobina o un capacitor cargado', 'el cierre se bloquea hasta descargar', true, true),
  e(20, 'INSTRUMENTATION', 'nb', 'escribir datos brutos a mano en lugar de importarlos de una lectura', 'la rúbrica no acredita la medición'),
  // Errores específicos del circuito LC (§9, E21–E40)
  e(21, 'EXPERIMENTAL', 'err', 'montar el electrolítico al revés o usarlo en el lazo LC', 'el enclavamiento no energiza; con tensión inversa se daña', false, true),
  e(22, 'EXPERIMENTAL', 'err', 'fijar la fuente por encima de la tensión nominal del capacitor', 'la protección de la fuente corta la salida', true, true),
  e(23, 'EXPERIMENTAL', 'err', 'cerrar S2 con S1 todavía cerrado y la fuente encendida', 'la fuente excita el lazo: la oscilación se altera'),
  e(24, 'EXPERIMENTAL', 'err', 'retirar o girar un capacitor cargado', 'la retirada se bloquea hasta descargarlo', true, true),
  e(25, 'EXPERIMENTAL', 'nb', 'confundir µF con F al calcular f₀', 'la frecuencia sale mil veces fuera de escala'),
  e(26, 'INSTRUMENTATION', 'err', 'registrar con una base de tiempo lenta (pocas muestras por ciclo)', 'aliasing: aparece una oscilación lenta falsa'),
  e(27, 'INSTRUMENTATION', 'err', 'dejar el multímetro en Ω, C o L sobre el capacitor con el circuito activo', 'su fuente de prueba carga el lazo y altera la energía'),
  e(28, 'EXPERIMENTAL', 'err', 'oscilar con la bobina de alambre fino (R alta)', 'la oscilación queda sobreamortiguada: los picos desaparecen'),
  e(29, 'EXPERIMENTAL', 'err', 'abrir S2 con corriente en la bobina', 'sobretensión inductiva que la protección recorta', true, true),
  e(30, 'EXPERIMENTAL', 'err', 'dejar un capacitor en el zócalo auxiliar', 'la capacitancia total y f cambian: la comparación se equivoca'),
  e(31, 'EXPERIMENTAL', 'nb', 'calcular f₀ con 1/LC en lugar de 1/√(LC)', 'la frecuencia predicha es errónea'),
  e(32, 'INSTRUMENTATION', 'err', 'registrar la corriente sin poner en cero la pinza', 'la corriente no vuelve a cero: offset'),
  e(33, 'EXPERIMENTAL', 'nb', 'suponer que la energía se conserva con R > 0', 'se ignora la disipación en la resistencia del lazo'),
  e(34, 'EXPERIMENTAL', 'err', 'cambiar la bobina o el capacitor con el lazo cerrado', 'el enclavamiento lo impide y la energía queda en el lazo'),
  e(35, 'EXPERIMENTAL', 'err', 'retirar el capacitor sin abrir las presillas', 'la retirada se rechaza'),
  e(36, 'EXPERIMENTAL', 'nb', 'creer que la corriente está en fase con la tensión del capacitor', 'se ignora el desfase de 90°'),
  e(37, 'INSTRUMENTATION', 'err', 'apoyar la punta en un borne sin conexión', 'la entrada flota y capta la red (60 Hz)'),
  e(38, 'EXPERIMENTAL', 'nb', 'escribir una energía negativa', 'la energía no puede ser negativa: el resultado se rechaza'),
  e(39, 'EXPERIMENTAL', 'err', 'cerrar la pinza de corriente alrededor del capacitor', 'colisión: la mordaza no puede atravesar la pieza'),
  e(40, 'EXPERIMENTAL', 'err', 'registrar sin cerrar el lazo o sin bobina', 'no hay intercambio de energía: curva plana'),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f26fb.Exx`. */
export const errKeyF26 = (x: SimulatedErrorF26) => x.evidenceKey.replace(/^(err|nb):/, '');
