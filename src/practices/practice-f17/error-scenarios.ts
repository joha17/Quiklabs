/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f17fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF17 } from '../../simulation/f17-world/world';

export type F17Scenario = (typeof SF17)[keyof typeof SF17];
export const F17_SCENARIOS: F17Scenario[] = Object.values(SF17);

export interface SimulatedErrorF17 {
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

const e = (n: number, group: SimulatedErrorF17['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF17 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F17-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f17fb.${id}`, recoverable, fixture: `f17-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F17: SimulatedErrorF17[] = [
  // 20 errores experimentales específicos
  e(1, 'EXPERIMENTAL', 'nb', 'declarar repulsiva la fuerza entre cargas opuestas (o al revés)', 'el sentido de la fuerza contradice el signo del producto q₁q₂'),
  e(2, 'EXPERIMENTAL', 'nb', 'usar la separación entre superficies (calibre) como r', 'r queda menor que la distancia entre centros y F predicha sale alta'),
  e(3, 'EXPERIMENTAL', 'err', 'acercar el carro hasta que las esferas se toquen', 'se reparten la carga y la carga puntual deja de valer: el carro se detiene en el contacto'),
  e(4, 'EXPERIMENTAL', 'err', 'apoyar la punta en el papel energizado con el multímetro en modo corriente', 'cortocircuito entre la punta y el COM: la fuente se corta y el puesto se bloquea', true, true),
  e(5, 'EXPERIMENTAL', 'err', 'dejar el COM del voltímetro en el borne «+» de la fuente', 'todas las tensiones del mapa salen con el signo cambiado'),
  e(6, 'EXPERIMENTAL', 'err', 'apoyar la punta fuera del papel conductor', 'no hay potencial definido: la lectura se rechaza'),
  e(7, 'EXPERIMENTAL', 'err', 'mover un electrodo o un cable con la fuente encendida', 'transitorio en el papel y mapa no comparable con el anterior'),
  e(8, 'EXPERIMENTAL', 'nb', 'interpretar las flechas del campo como líneas de potencial', 'campo y equipotenciales se confunden'),
  e(9, 'EXPERIMENTAL', 'nb', 'atribuir al potencial unidades de N/C', 'dimensión equivocada del potencial'),
  e(10, 'EXPERIMENTAL', 'nb', 'sumar magnitudes de fuerzas en lugar de componentes', 'la fuerza neta sale mayor y sin dirección'),
  e(11, 'EXPERIMENTAL', 'err', 'medir fuerzas sin poner en cero el sensor descargado', 'F contra r presenta un corrimiento constante'),
  e(12, 'EXPERIMENTAL', 'err', 'usar una carga de prueba comparable a las fuentes', 'la carga de prueba perturba las fuentes: el campo medido no es el del sistema'),
  e(13, 'EXPERIMENTAL', 'err', 'leer el electrómetro sin conectarlo a tierra', 'el potencial incorpora una constante flotante'),
  e(14, 'EXPERIMENTAL', 'nb', 'tomar el mapa del papel como el campo en el espacio libre', 'se ignoran las fronteras del papel'),
  e(15, 'EXPERIMENTAL', 'err', 'conectar los dos electrodos al mismo borne', 'el papel queda equipotencial y el campo casi nulo'),
  e(16, 'EXPERIMENTAL', 'err', 'leer el voltímetro sin apoyar la punta', 'medida sin contacto: no hay dato'),
  e(17, 'EXPERIMENTAL', 'err', 'leer la fuerza con el carro todavía en movimiento', 'F incorpora la oscilación del sensor'),
  e(18, 'EXPERIMENTAL', 'err', 'subir la fuente por encima de 12 V con el papel conectado', 'la fuente se corta y el puesto se bloquea', true, true),
  e(19, 'EXPERIMENTAL', 'nb', 'dibujar saliente el campo de una carga negativa', 'vector E invertido'),
  e(20, 'EXPERIMENTAL', 'nb', 'mezclar en el mapa lecturas de fronteras distintas', 'el mapa resultante se atribuye a una configuración que no existió'),
  // 20 errores de instrumentación, registro o montaje
  e(21, 'INSTRUMENTATION', 'err', 'omitir el cero de la sonda de campo o del voltímetro, o leer con la pesa colgada', 'cada lectura incorpora el sesgo de origen'),
  e(22, 'INSTRUMENTATION', 'err', 'elegir un rango del sensor inferior a la fuerza', 'la señal satura (clipped) y subestima el máximo'),
  e(23, 'INSTRUMENTATION', 'err', 'leer un sensor sin conector o el papel con un cable suelto', 'no hay señal: la etapa no se acredita'),
  e(24, 'INSTRUMENTATION', 'err', 'muestrear el sensor de fuerza a menos de 6 Hz con la oscilación viva', 'la media no captura la oscilación (aliasing)'),
  e(25, 'INSTRUMENTATION', 'err', 'dejar la pantalla a tierra entre las esferas', 'el sensor mide la imagen de A en la pantalla, no la interacción A–B'),
  e(26, 'INSTRUMENTATION', 'err', 'montar el sensor inclinado respecto del eje', 'mide la proyección F·cos α'),
  e(27, 'INSTRUMENTATION', 'err', 'omitir la calibración con la pesa patrón', 'las fuerzas quedan multiplicadas por el factor de escala del sensor'),
  e(28, 'INSTRUMENTATION', 'err', 'dejar el soporte del sensor sin trabar', 'la fuerza corre el soporte y cambia r durante el ensayo'),
  e(29, 'INSTRUMENTATION', 'err', 'leer la regla de costado', 'error de paralaje en la posición del carro'),
  e(30, 'INSTRUMENTATION', 'err', 'leer antes de que el instrumento se estabilice', 'valor transitorio tomado como estacionario'),
  e(31, 'INSTRUMENTATION', 'nb', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  e(32, 'INSTRUMENTATION', 'nb', 'mezclar en la serie F(r) lecturas con cargas o configuración del sensor distintas', 'el ensayo mezcla dos condiciones físicas'),
  e(33, 'INSTRUMENTATION', 'nb', 'lecturas de otro ensayo en la misma fila (posición, cargas o punto distintos)', 'datos incompatibles con el montaje'),
  e(34, 'INSTRUMENTATION', 'nb', 'conversión nC → C, mN → N o cm → m errónea', 'resultado en escala incorrecta'),
  e(35, 'INSTRUMENTATION', 'nb', '1/r², |F| o la pendiente redondeados a dos cifras antes de usarlos', 'sesgo por truncamiento'),
  e(36, 'INSTRUMENTATION', 'nb', '|F|, la pendiente o el exponente con el signo cambiado', 'pendiente e interpretación contradicen la dirección real'),
  e(37, 'INSTRUMENTATION', 'nb', 'menos de tres repeticiones válidas a 10 cm', 'repetibilidad no sustentada'),
  e(38, 'INSTRUMENTATION', 'nb', 'u escrita menor que la tipo B de los instrumentos', 'intervalo subestimado'),
  e(39, 'INSTRUMENTATION', 'err', 'seguir midiendo después de golpear la esfera A con el carro', 'el sensor quedó corrido: el modelo del ensayo ya no describe la señal'),
  e(40, 'INSTRUMENTATION', 'err', 'cerrar el puesto con la fuente encendida o conductores cargados', 'queda energía en el puesto: el cierre se rechaza', true, true),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f17fb.Exx`. */
export const errKeyF17 = (x: SimulatedErrorF17) => x.evidenceKey.replace(/^(err|nb):/, '');
