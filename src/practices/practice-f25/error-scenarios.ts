/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f25fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF25 } from '../../simulation/f25-world/world';

export type F25Scenario = (typeof SF25)[keyof typeof SF25];
export const F25_SCENARIOS: F25Scenario[] = Object.values(SF25);

export interface SimulatedErrorF25 {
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

const e = (n: number, group: SimulatedErrorF25['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF25 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F25-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f25fb.${id}`, recoverable, fixture: `f25-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F25: SimulatedErrorF25[] = [
  // Errores generales de instrumentación, registro y montaje (§9, E01–E20)
  e(1, 'INSTRUMENTATION', 'err', 'armar el osciloscopio apagado o leer el multímetro en «off»', 'no hay lecturas nuevas: el instrumento no tiene alimentación'),
  e(2, 'INSTRUMENTATION', 'err', 'registrar o leer un canal con la sonda en su gancho o el cable suelto', 'canal sin señal: la lectura no vale'),
  e(3, 'INSTRUMENTATION', 'err', 'registrar sin poner en cero la sonda de corriente, o ponerla en cero con corriente circulando', 'offset cuantificable en cada corriente leída'),
  e(4, 'INSTRUMENTATION', 'err', 'sonda diferencial con las pinzas cruzadas', 'la tensión sale con el signo cambiado'),
  e(5, 'INSTRUMENTATION', 'err', 'escala o rango del sensor menor que la señal', 'saturación señalizada (clipped): la meseta no se ve'),
  e(6, 'INSTRUMENTATION', 'err', 'girar la perilla de la fuente durante un registro o leer el multímetro antes de que se estabilice', 'la traza o la lectura registra un transitorio, no el valor estacionario'),
  e(7, 'INSTRUMENTATION', 'err', 'cambiar la escala, la base de tiempo, el disparo o la sonda durante un registro', 'la lectura y su metadato quedan inconsistentes'),
  e(8, 'INSTRUMENTATION', 'nb', 'escribir un resultado sin elegir su unidad', 'la libreta queda incompleta'),
  e(9, 'INSTRUMENTATION', 'nb', 'escribir un valor con el prefijo SI equivocado (ms como s, mH como H…)', 'el cálculo difiere de la lectura en SI'),
  e(10, 'EXPERIMENTAL', 'nb', 'tomar τ de menos de tres ascensos válidos', 'la incertidumbre estadística no es estimable'),
  e(11, 'EXPERIMENTAL', 'nb', 'promediar ascensos con distinto resistor o bobina', 'la agrupación se rechaza por sus metadatos'),
  e(12, 'INSTRUMENTATION', 'nb', 'usar la misma lectura o el mismo registro en dos filas', 'la cinta no tiene evidencia del ensayo repetido'),
  e(13, 'EXPERIMENTAL', 'err', 'soltar una pieza en el aire', 'cae sobre la mesada'),
  e(14, 'EXPERIMENTAL', 'err', 'arrastrar un aparato atornillado', 'el gesto no lo mueve: tornillos y topes conservan la pose'),
  e(15, 'EXPERIMENTAL', 'err', 'llevar una pieza a través del tablero de la mesada', 'el contacto detiene el movimiento'),
  e(16, 'EXPERIMENTAL', 'err', 'enchufar un módulo en un zócalo ocupado o encimarlo sobre otra pieza', 'el encaje se rechaza, sin penetración'),
  e(17, 'EXPERIMENTAL', 'err', 'soltar una pieza con demasiada rapidez', 'golpe registrado'),
  e(18, 'EXPERIMENTAL', 'err', 'tocar los bornes con el circuito energizado o la bobina con corriente', 'la seguridad lo impide y se registra el evento', true, true),
  e(19, 'EXPERIMENTAL', 'err', 'cerrar el puesto con la fuente encendida', 'el cierre se bloquea hasta apagarla', true, true),
  e(20, 'INSTRUMENTATION', 'nb', 'dato escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: la rúbrica no acredita la actividad'),
  // Errores específicos del circuito RL (§9, E21–E40)
  e(21, 'EXPERIMENTAL', 'err', 'energizar la bobina con el puente en lugar del resistor', 'casi sin resistencia en el lazo: la fuente entra en límite de corriente'),
  e(22, 'EXPERIMENTAL', 'err', 'abrir el lazo de la bobina con corriente y sin ruta de descarga', 'sobretensión: salta una chispa que se lleva toda la energía de la bobina', true, true),
  e(23, 'EXPERIMENTAL', 'nb', 'predecir τ = L/R sin la resistencia del bobinado', 'τ predicha sale mayor que la medida'),
  e(24, 'INSTRUMENTATION', 'err', 'enchufar el sensor de corriente al revés', 'la corriente sale negativa'),
  e(25, 'INSTRUMENTATION', 'err', 'registrar con una base de tiempo que deja menos de 10 muestras por τ o una ventana menor que 3τ', 'el transitorio no queda resuelto o no se ve la asíntota'),
  e(26, 'EXPERIMENTAL', 'err', 'cargar la bobina sin ruta de retorno (falta un módulo del lazo)', 'circuito abierto: I = 0'),
  e(27, 'INSTRUMENTATION', 'err', 'intercalar el multímetro en serie en modo voltímetro', 'sus 10 MΩ abren el lazo: I casi nula'),
  e(28, 'INSTRUMENTATION', 'err', 'poner el multímetro en modo amperímetro en paralelo con un elemento', 'cortocircuito: la fuente se limita y el fusible puede fundirse', true, true),
  e(29, 'EXPERIMENTAL', 'err', 'aplicar demasiada tensión sobre un resistor demasiado pequeño', 'la fuente llega a su límite de corriente y su tensión cae'),
  e(30, 'EXPERIMENTAL', 'nb', 'calcular L = τ·R sin la resistencia del bobinado', 'L sale sesgada hacia abajo'),
  e(31, 'EXPERIMENTAL', 'err', 'cambiar módulos o intercalar puntas con la fuente aplicada', 'el interbloqueo corta la fuente y la acción no se hace', true, true),
  e(32, 'EXPERIMENTAL', 'err', 'energizar con el diodo de supresión al revés', 'el diodo cortocircuita la fuente: entra en límite de corriente'),
  e(33, 'EXPERIMENTAL', 'err', 'sacar la bobina del tablero con corriente o durante un registro', 'el contacto se abre con chispa: transitorio interrumpido', true, true),
  e(34, 'EXPERIMENTAL', 'err', 'cerrar el puesto con corriente en la bobina', 'queda energía magnética: el cierre no se valida', true, true),
  e(35, 'EXPERIMENTAL', 'nb', 'confundir v_L con v_R', 'la tensión de la bobina en régimen no coincide con R_L·I∞'),
  e(36, 'EXPERIMENTAL', 'nb', 'calcular la energía con la corriente en mA como si fueran A', 'la energía sale un millón de veces mayor'),
  e(37, 'EXPERIMENTAL', 'nb', 'sumar R_tot sin la resistencia del sensor de corriente', 'la constante predicha es otra'),
  e(38, 'EXPERIMENTAL', 'err', 'medir τ con la bobina de núcleo saturable por encima de su corriente de saturación', 'L cambia con I: la curva no es exponencial'),
  e(39, 'EXPERIMENTAL', 'err', 'repetir un ascenso sin dejar que la corriente vuelva a cero', 'la curva empieza arriba: τ del cruce sale corta'),
  e(40, 'INSTRUMENTATION', 'err', 'tender la sonda o las puntas sobre el núcleo de una bobina', 'colisión del cable: el encaje se rechaza'),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f25fb.Exx`. */
export const errKeyF25 = (x: SimulatedErrorF25) => x.evidenceKey.replace(/^(err|nb):/, '');
