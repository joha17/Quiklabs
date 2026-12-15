/**
 * Escenarios docentes (§10) y catálogo de 46 errores simulables (§9: E01–E40 y los específicos E41–E46). Contrato de
 * cada error: `id`, `group`, `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado),
 * `evidenceKey` (`err:Exx` en el mundo o `nb:Exx` en la libreta), `feedbackKey` (`f29fb.Exx`), `recoverable` y
 * `fixture` (prueba de integración).
 */
import { SF29 } from '../../simulation/f29-world/world';

export type F29Scenario = (typeof SF29)[keyof typeof SF29];
export const F29_SCENARIOS: F29Scenario[] = Object.values(SF29);

export interface SimulatedErrorF29 {
  id: string;
  group: 'INSTRUMENTATION' | 'EXPERIMENTAL' | 'SPECIFIC';
  trigger: string;
  effect: string;
  evidenceKey: string;
  feedbackKey: string;
  recoverable: boolean;
  fixture: string;
  safety?: boolean;
}

const e = (n: number, group: SimulatedErrorF29['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF29 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F29-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f29fb.${id}`, recoverable, fixture: `f29-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F29: SimulatedErrorF29[] = [
  // E01–E20: instrumentación, registro y manipulación
  e(1, 'INSTRUMENTATION', 'err', 'leer el fotómetro con el lector apagado', 'no hay lectura nueva: el lector no tiene energía'),
  e(2, 'INSTRUMENTATION', 'err', 'leer el fotómetro con el cable del cabezal fuera del lector', 'circuito de medición abierto: lectura inválida'),
  e(3, 'INSTRUMENTATION', 'err', 'leer sin hacer el cero o hacerlo con el haz entrando por la ventana', 'la luz ambiente y el corrimiento quedan sumados, o el haz queda restado de todo'),
  e(4, 'INSTRUMENTATION', 'err', 'medir con el cabezal del fotómetro mirando hacia afuera', 'la ventana no recibe el haz: solo luz ambiente'),
  e(5, 'INSTRUMENTATION', 'err', 'medir el haz directo en el rango de 200 µW', 'la lectura satura (fuera de rango) y no es la potencia'),
  e(6, 'INSTRUMENTATION', 'err', 'leer con el disco sin trabar, girando, el elemento sin tornillo o un carro suelto', 'valor transitorio tomado como estacionario'),
  e(7, 'INSTRUMENTATION', 'err', 'cambiar de rango después de hacer el cero', 'el corrimiento del nuevo rango queda sin descontar'),
  e(8, 'INSTRUMENTATION', 'nb', 'guardar θc, f o la distancia imagen sin unidad', 'el número no se puede interpretar'),
  e(9, 'INSTRUMENTATION', 'nb', 'convertir cm ↔ m, nm ↔ m o ° ↔ rad mal', 'resultado en escala incorrecta'),
  e(10, 'INSTRUMENTATION', 'nb', 'menos de tres pares de reflexión, de refracción o de filas del espejo', 'repetibilidad e incertidumbre no estimables'),
  e(11, 'INSTRUMENTATION', 'nb', 'mezclar en una fila lecturas de giros, montajes o posiciones distintos', 'datos incompatibles con un mismo ensayo'),
  e(12, 'INSTRUMENTATION', 'nb', 'usar la misma lectura en dos filas', 'la cinta no tiene un ensayo nuevo para esa fila'),
  e(13, 'INSTRUMENTATION', 'err', 'soltar el espejo, el bloque o un espejo esférico en el aire', 'cae: el espejo se raya o el bloque se desportilla y dispersa luz', false, true),
  e(14, 'INSTRUMENTATION', 'err', 'girar el disco con la traba puesta o empujar un carro apretado', 'el gesto se rechaza: la traba y el tornillo conservan la pose'),
  e(15, 'INSTRUMENTATION', 'err', 'llevar una pieza por debajo de la mesada', 'el movimiento se detiene en el contacto'),
  e(16, 'INSTRUMENTATION', 'err', 'poner un segundo elemento sobre el disco ocupado', 'encaje rechazado, sin superposición'),
  e(17, 'INSTRUMENTATION', 'err', 'empujar un carro más de 25 cm de una vez', 'el carro golpea: el banco vibra y la imagen tiembla'),
  e(18, 'INSTRUMENTATION', 'err', 'cambiar la rendija o el filtro con la fuente encendida', 'se toca la carcasa caliente con el haz sin tapar: evento registrado', true, true),
  e(19, 'INSTRUMENTATION', 'err', 'cerrar el puesto con la fuente o el objeto luminoso encendido', 'cierre bloqueado hasta apagar', true, true),
  e(20, 'INSTRUMENTATION', 'nb', 'escribir un dato o la observación del ángulo crítico sin lectura que lo respalde', 'sin procedencia: dato no observado'),
  // E21–E40: específicos de la óptica geométrica
  e(21, 'EXPERIMENTAL', 'err', 'leer el ángulo desde la superficie y no desde la normal', 'se lee el complemento: Snell no se cumple'),
  e(22, 'EXPERIMENTAL', 'err', 'girar el elemento respecto de la línea 0° sin volver a alinearlo', 'la normal real ya no es la del disco: lecturas desplazadas'),
  e(23, 'EXPERIMENTAL', 'err', 'poner el fotómetro detrás del espejo opaco', 'no llega luz: lectura cero'),
  e(24, 'EXPERIMENTAL', 'nb', 'anotar el haz reflejado como refractado', 'el índice calculado no corresponde al bloque'),
  e(25, 'EXPERIMENTAL', 'err', 'buscar el refractado por encima del ángulo crítico', 'reflexión total interna: no hay haz transmitido'),
  e(26, 'EXPERIMENTAL', 'err', 'buscar en la pantalla la imagen del convexo o de un objeto dentro del foco', 'la imagen es virtual: no se forma en la pantalla'),
  e(27, 'EXPERIMENTAL', 'err', 'medir imágenes con el diafragma grande', 'aberración esférica: foco extendido y mancha ancha'),
  e(28, 'EXPERIMENTAL', 'nb', 'predecir θc con el índice medido con otro filtro', 'la dispersión se pierde: predicción del color equivocado'),
  e(29, 'EXPERIMENTAL', 'err', 'montar la lente en el aro de los espejos', 'el modelo no corresponde: montaje rechazado'),
  e(30, 'EXPERIMENTAL', 'err', 'alinear o leer el disco o la regla mirando de costado', 'paralaje: ángulo o posición falsos'),
  e(31, 'EXPERIMENTAL', 'err', 'no centrar el elemento sobre el eje del disco', 'el haz no pasa por el centro: trayectorias y desviación inesperadas'),
  e(32, 'EXPERIMENTAL', 'err', 'arrastrar la pantalla contra el espejo o el objeto', 'el carro se detiene en el tope: sin solape'),
  e(33, 'EXPERIMENTAL', 'err', 'levantar la fuente encendida hacia la cara', 'bloqueo de seguridad óptica: emisión cortada', true, true),
  e(34, 'EXPERIMENTAL', 'nb', 'dar positiva la distancia imagen del convexo', 'signo incorrecto: se trata la imagen virtual como real'),
  e(35, 'EXPERIMENTAL', 'nb', 'medir d_o desde el índice del carro y no desde el polo', 'sesgo de 1,2 cm: f estimada errónea'),
  e(36, 'EXPERIMENTAL', 'nb', 'decir que del vidrio al aire no hay reflexión parcial', 'Fresnel: parte del haz se refleja siempre'),
  e(37, 'EXPERIMENTAL', 'err', 'dejar el cabezal del fotómetro en el camino del haz incidente', 'el haz se bloquea en el cabezal: intersección visible'),
  e(38, 'EXPERIMENTAL', 'err', 'medir con luz blanca (sin filtro)', 'fuera de la banda calibrada: n no definido para la lectura'),
  e(39, 'EXPERIMENTAL', 'err', 'mover, girar o sacar el elemento con el tornillo puesto', 'el tornillo lo sujeta: el ángulo no cambia'),
  e(40, 'EXPERIMENTAL', 'nb', 'concluir que el convexo da imagen real de un objeto real', 'resultado falso: los rayos no convergen en la pantalla'),
  // E41–E46: específicos de la sesión
  e(41, 'SPECIFIC', 'err', 'medir con el haz corrido del centro del disco', 'el rayo no va al centro del semicírculo: refracta también en el arco'),
  e(42, 'SPECIFIC', 'nb', 'calcular n con los cosenos (ángulos desde la superficie)', 'tabla angular incorrecta: n no es la del bloque'),
  e(43, 'SPECIFIC', 'err', 'buscar el ángulo crítico con la cara plana hacia la fuente', 'de aire a vidrio no hay crítico: n₁ y n₂ invertidos'),
  e(44, 'SPECIFIC', 'err', 'ajustar el elemento con la plataforma sin trabar', 'el disco se arrastra: la normal se desplaza'),
  e(45, 'SPECIFIC', 'err', 'girar el espejo hasta que el haz llegue a su respaldo', 'el soporte opaco detiene el haz y se registra'),
  e(46, 'SPECIFIC', 'nb', 'dar pérdida nula en el balance R + T del bloque', 'se ignora el reflejo en la segunda interfaz y la absorción: balance no válido'),
];

/** Clave corta (E01…E46), que también es la clave de retroalimentación `f29fb.Exx`. */
export const errKeyF29 = (x: SimulatedErrorF29) => x.evidenceKey.replace(/^(err|nb):/, '');
