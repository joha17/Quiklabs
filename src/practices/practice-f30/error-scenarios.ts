/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f30fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF30 } from '../../simulation/f30-world/world';

export type F30Scenario = (typeof SF30)[keyof typeof SF30];
export const F30_SCENARIOS: F30Scenario[] = Object.values(SF30);

export interface SimulatedErrorF30 {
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

const e = (n: number, group: SimulatedErrorF30['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF30 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F30-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f30fb.${id}`, recoverable, fixture: `f30-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F30: SimulatedErrorF30[] = [
  // Instrumentación genérica (§9: encendido, conexión, cero, polaridad, rango, ajuste, escala)
  e(1, 'INSTRUMENTATION', 'err', 'barrer o leer con el fotómetro apagado, el láser apagado o el obturador cerrado', 'no hay señal: el barrido sale plano y la etapa no se acredita'),
  e(2, 'INSTRUMENTATION', 'err', 'barrer con el fotodiodo desconectado', 'el fotómetro solo ve su propio cero'),
  e(3, 'INSTRUMENTATION', 'err', 'barrer sin poner el fotómetro en cero o con el cero hecho con el haz entrando', 'cada lectura arrastra el fondo o le falta parte de la señal'),
  e(4, 'INSTRUMENTATION', 'err', 'barrer con la sonda invertida', 'las lecturas salen negativas: los máximos se ven como mínimos'),
  e(5, 'INSTRUMENTATION', 'err', 'leer el fotómetro fuera de escala', 'la lectura se pierde (sobre rango)'),
  e(6, 'INSTRUMENTATION', 'err', 'mover el micrómetro, la diapositiva o el carro durante un barrido, o barrer más rápido que la respuesta del sensor', 'el barrido mezcla dos configuraciones o arrastra la respuesta: los rasgos se corren'),
  e(7, 'INSTRUMENTATION', 'err', 'cambiar la ganancia a mitad de un barrido', 'las dos mitades del perfil quedan en escalas distintas'),
  e(8, 'INSTRUMENTATION', 'nb', 'calcular a, d o λ sin escribir la unidad', 'el resultado no se puede interpretar'),
  e(9, 'INSTRUMENTATION', 'nb', 'convertir mal mm → m, nm → m o cm → m', 'el resultado queda en una escala equivocada (potencias de 10)'),
  e(10, 'INSTRUMENTATION', 'nb', 'sacar la pendiente con menos de tres distancias', 'la tendencia lineal no queda sustentada'),
  e(11, 'INSTRUMENTATION', 'nb', 'tomar los rasgos de una fila de dos barridos distintos', 'se mezclan configuraciones (otra D, otro par u otra λ)'),
  e(12, 'INSTRUMENTATION', 'nb', 'usar la misma lectura en dos filas', 'una medición cuenta dos veces'),
  // Montaje y manipulación
  e(13, 'INSTRUMENTATION', 'err', 'dejar caer un módulo desde más de 3 cm', 'el borde se astilla: el ancho ya no es el del tambor ni el de la etiqueta'),
  e(14, 'INSTRUMENTATION', 'err', 'empujar el carro de la pantalla con la traba puesta', 'el carro no se mueve y se raya el carril'),
  e(15, 'INSTRUMENTATION', 'err', 'soltar una pieza por debajo de la mesada', 'la pieza no puede atravesar el tablero: se rechaza'),
  e(16, 'INSTRUMENTATION', 'err', 'meter un módulo con la ranura ocupada', 'se rayan las dos piezas: se rechaza'),
  e(17, 'INSTRUMENTATION', 'err', 'llevar el carro contra un tope a más de 30 cm/s', 'la platina se corre en su asiento hasta revisar el carro'),
  e(18, 'INSTRUMENTATION', 'err', 'cambiar un módulo con el láser encendido y el obturador abierto', 'reflejos del haz hacia la mano y los ojos: se rechaza y se bloquea', true, true),
  e(19, 'INSTRUMENTATION', 'err', 'cerrar el puesto con el láser encendido', 'el haz queda libre en la sala: se rechaza', true, true),
  e(20, 'INSTRUMENTATION', 'nb', 'escribir a mano un dato que debía importarse de una lectura', 'sin procedencia: dato no observado'),
  // Errores experimentales específicos
  e(21, 'EXPERIMENTAL', 'nb', 'usar a sen θ = mλ (mínimos) con un patrón de doble rendija, o d sen θ = nλ con la rendija simple', 'la magnitud obtenida no es la de la máscara usada'),
  e(22, 'EXPERIMENTAL', 'err', 'barrer con la rendija cerrada (ancho cero)', 'no pasa luz: el perfil queda plano'),
  e(23, 'EXPERIMENTAL', 'err', 'barrer una rendija de menos de 0,02 mm', 'fuera del modelo de Fraunhofer válido: el barrido se rechaza'),
  e(24, 'EXPERIMENTAL', 'err', 'barrer con el láser desalineado (centro a más de 1 mm o haz corrido más de 0,5 mm)', 'la iluminación es desigual y el patrón queda corrido y asimétrico'),
  e(25, 'EXPERIMENTAL', 'nb', 'creer que dos fuentes independientes producen franjas estables', 'se ignora la coherencia'),
  e(26, 'EXPERIMENTAL', 'nb', 'medir y desde el borde de la escala o desde el borde de la mancha central y no desde su centro', 'la distancia al rasgo queda corrida'),
  e(27, 'EXPERIMENTAL', 'nb', 'confundir µm con mm en a o d', 'el ancho o la separación salen 1000 veces equivocados'),
  e(28, 'EXPERIMENTAL', 'nb', 'usar la aproximación paraxial y = mλD/a con θ > 0,05 rad', 'el resultado arrastra el error de sen θ ≈ tan θ'),
  e(29, 'EXPERIMENTAL', 'err', 'medir con la lámpara blanca como si fuera monocromática', 'los órdenes se ensanchan y se mezclan: no hay una λ'),
  e(30, 'EXPERIMENTAL', 'err', 'llevar el carro de la pantalla hasta el portamuestras', 'el carro choca con el portamuestras y queda en el tope'),
  e(31, 'EXPERIMENTAL', 'err', 'leer un máximo recortado por el fondo de escala', 'la posición del máximo queda indeterminada en la meseta'),
  e(32, 'EXPERIMENTAL', 'err', 'barrer con las luces de la sala encendidas o con una luz distinta a la del cero', 'el fondo de luz ambiente llena los mínimos'),
  e(33, 'EXPERIMENTAL', 'err', 'dejar la diapositiva entre dos pares', 'el haz cae en la parte opaca: no hay patrón'),
  e(34, 'EXPERIMENTAL', 'err', 'tocar los tornillos del láser, cambiar de módulo o apagarlo durante un barrido', 'el patrón se mueve a mitad del barrido'),
  e(35, 'EXPERIMENTAL', 'err', 'medir D desde el índice del carro del portamuestras y no desde el plano de las rendijas', 'D sale 3,0 cm larga: a y d quedan sesgados'),
  e(36, 'EXPERIMENTAL', 'nb', 'creer que la mancha central se angosta al cerrar la rendija', 'se invierte la relación ancho–difracción'),
  e(37, 'EXPERIMENTAL', 'nb', 'tomar los mínimos de la envolvente como franjas de interferencia', 'la separación obtenida es la del ancho a, no la de d'),
  e(38, 'EXPERIMENTAL', 'nb', 'creer que al duplicar d la interfranja se duplica', 'se invierte la relación Δy ∝ 1/d'),
  e(39, 'EXPERIMENTAL', 'err', 'barrer con un paso mayor que media interfranja', 'los rasgos quedan entre muestras (submuestreo): órdenes perdidos o falsos'),
  e(40, 'EXPERIMENTAL', 'err', 'usar el rótulo de un diodo sin certificado (violeta) como λ conocida', 'λ hipotética: lo calculado con ella no es una medición trazable'),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f30fb.Exx`. */
export const errKeyF30 = (x: SimulatedErrorF30) => x.evidenceKey.replace(/^(err|nb):/, '');
